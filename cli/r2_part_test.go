package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestR2MultipartRestartsAllParts(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const upload = "22222222-2222-4222-8222-222222222222"
	const other = "33333333-3333-4333-8333-333333333333"
	plan, _ := planMultipart(multipartPreferredPart + 3)
	var grants []string
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Part int64 `json:"part"`
		}
		if json.NewDecoder(r.Body).Decode(&body) != nil {
			t.Error("bad request")
		}
		section, _ := plan.part(body.Part)
		grants = append(grants, strconv.FormatInt(body.Part, 10))
		signed := "https://" + strings.Repeat("a", 32) + ".r2.cloudflarestorage.com/bucket/staging/" + other + "/" + game + "/" + upload + "/" + other + "?partNumber=" + strconv.FormatInt(body.Part, 10) + "&uploadId=id&X-Amz-Date=date&X-Amz-Expires=300&X-Amz-SignedHeaders=content-length%3Bhost&X-Amz-Signature=secret"
		json.NewEncoder(w).Encode(map[string]any{"status": "issued", "url": signed, "partNumber": body.Part, "expectedBytes": section.Size})
	}))
	defer api.Close()
	origin, _ := url.Parse(api.URL)
	file, err := os.CreateTemp(t.TempDir(), "source")
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	if err := file.Truncate(plan.TotalBytes); err != nil {
		t.Fatal(err)
	}
	fail := true
	var sizes []int64
	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.Header.Get("Authorization") != "" {
			t.Error("token sent to storage")
		}
		n, e := io.Copy(io.Discard, r.Body)
		if e != nil {
			t.Error(e)
		}
		sizes = append(sizes, n)
		if fail && len(sizes) == 2 {
			return nil, errors.New("network failed")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("")), Header: make(http.Header)}, nil
	})}
	args := func() error {
		return transferR2Parts(api.Client(), storage, origin, "secret", game, "test", upload, file, plan, 1, plan.PartCount, func() bool { return true }, io.Discard)
	}
	if err := args(); err == nil || strings.Contains(err.Error(), "secret") {
		t.Fatal("expected safe transfer failure")
	}
	fail = false
	if err := args(); err != nil {
		t.Fatal(err)
	}
	if strings.Join(grants, ",") != "1,2,1,2" || len(sizes) != 4 || sizes[0] != multipartPreferredPart || sizes[1] != 3 || sizes[2] != multipartPreferredPart || sizes[3] != 3 {
		t.Fatalf("unexpected transfer: %v %v", grants, sizes)
	}
}

func TestR2PartGrantValidation(t *testing.T) {
	game := "11111111-1111-4111-8111-111111111111"
	upload := "22222222-2222-4222-8222-222222222222"
	other := "33333333-3333-4333-8333-333333333333"
	raw := "https://" + strings.Repeat("a", 32) + ".r2.cloudflarestorage.com/bucket/staging/" + other + "/" + game + "/" + upload + "/" + other + "?partNumber=1&uploadId=id&X-Amz-Date=date&X-Amz-Expires=300&X-Amz-SignedHeaders=content-length%3Bhost&X-Amz-Signature=secret"
	if !validR2PartURL(raw, game, upload, 1) {
		t.Fatal("valid grant rejected")
	}
	for _, bad := range []string{strings.Replace(raw, "https:", "http:", 1), strings.Replace(raw, ".r2.cloudflarestorage.com", ".r2.cloudflarestorage.com.evil.test", 1), strings.Replace(raw, game, other, 1), raw + "&partNumber=2", strings.Replace(raw, "partNumber=1", "partNumber=2", 1)} {
		if validR2PartURL(bad, game, upload, 1) {
			t.Fatal("unsafe grant accepted")
		}
	}
}

func TestR2PartRejectsChangedFileBeforeGrant(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const upload = "22222222-2222-4222-8222-222222222222"
	digest := sha256.Sum256([]byte("abc"))
	grantCalled := false
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			grantCalled = true
			return
		}
		fmt.Fprintf(w, `{"id":%q,"game":%q,"channel":"test","state":"open","totalBytes":3,"partBytes":8388608,"partCount":1,"sha256":%q}`, upload, game, hex.EncodeToString(digest[:]))
	}))
	defer server.Close()
	file := filepath.Join(t.TempDir(), "game.bin")
	if err := os.WriteFile(file, []byte("xyz"), 0600); err != nil {
		t.Fatal(err)
	}
	err := run([]string{"upload", "part", "-base", server.URL, "-allow-loopback", "-game", game, "-upload", upload, "-file", file, "-part", "1"}, strings.NewReader("ting_pub_"+strings.Repeat("b", 43)), io.Discard)
	if err == nil || grantCalled {
		t.Fatal("changed file was allowed to request a grant")
	}
}

func TestR2PartTransferNoRedirectOrSecret(t *testing.T) {
	called := false
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { called = true }))
	defer target.Close()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "PUT" || r.ContentLength != 3 || r.Header.Get("Authorization") != "" {
			t.Error("bad storage request")
		}
		data, _ := io.ReadAll(r.Body)
		if string(data) != "abc" {
			t.Error("wrong data")
		}
		http.Redirect(w, r, target.URL, http.StatusFound)
	}))
	defer server.Close()
	client := server.Client()
	client.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	secret := url.QueryEscape("private-value")
	err := putR2Part(client, server.URL+"?signature="+secret, strings.NewReader("abc"), 3)
	if err == nil || called || strings.Contains(err.Error(), secret) {
		t.Fatal("redirect followed or credential exposed")
	}
}
