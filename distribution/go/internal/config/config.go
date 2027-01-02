package config

import (
	"bytes"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net"
	"net/url"
	"os"
	"regexp"
	"runtime"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	// MaxConfigBytes caps Ting.Config.json size to match the Windows host.
	MaxConfigBytes  = 32768
	maxPemBytes     = 16384
	WindowsPlatform = "windows-x64"
	LinuxPlatform   = "linux-x64"
)

var (
	uuidLowerRe = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)
	keyIDRe     = regexp.MustCompile(`^[A-Za-z0-9._-]{1,100}$`)
	accountIDRe = regexp.MustCompile(`^[a-f0-9]{32}$`)
	bucketRe    = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$`)
	accentRe    = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

	allowedTemplates = map[string]struct{}{
		"cinematic": {},
		"community": {},
		"library":   {},
		"mmorpg":    {},
		"fps":       {},
		"rpg":       {},
		"minecraft": {},
		"scifi":     {},
	}

	requiredFields = []string{
		"projectId",
		"workspaceId",
		"channelUrl",
		"publicKeyPem",
		"keyId",
		"deliveryOrigin",
		"accountId",
		"bucket",
	}

	allowedFields = map[string]struct{}{
		"projectId":       {},
		"workspaceId":     {},
		"channelUrl":      {},
		"publicKeyPem":    {},
		"keyId":           {},
		"deliveryOrigin":  {},
		"accountId":       {},
		"bucket":          {},
		"brandName":       {},
		"accent":          {},
		"template":        {},
		"launcherMetaUrl": {},
		"platform":        {},
	}
)

// DeliveryPolicy captures the trusted R2 origin and bucket scope from configuration.
type DeliveryPolicy struct {
	DeliveryOrigin string
	AccountID      string
	Bucket         string
	WorkspaceID    string
	ProjectID      string
}

// Config holds the validated trusted Ting.Config.json settings.
type Config struct {
	ProjectID       string
	WorkspaceID     string
	ChannelURL      string
	PublicKeyPEM    string
	PublicKey       *rsa.PublicKey
	KeyFingerprint  string
	KeyID           string
	DeliveryOrigin  string
	AccountID       string
	Bucket          string
	BrandName       string
	Accent          string
	Template        string
	LauncherMetaURL string
	Platform        string
	Policy          DeliveryPolicy
}

// Parse parses and validates a JSON Ting.Config.json payload.
func Parse(data []byte) (*Config, error) {
	if len(data) == 0 || len(data) > MaxConfigBytes {
		return nil, errors.New("invalid delivery configuration size")
	}

	fields, err := decodeFlatStringObject(data)
	if err != nil {
		return nil, err
	}

	for _, req := range requiredFields {
		if _, ok := fields[req]; !ok {
			return nil, fmt.Errorf("missing required configuration field %q", req)
		}
	}

	projectID := fields["projectId"]
	if !uuidLowerRe.MatchString(projectID) {
		return nil, errors.New("invalid projectId: expected lowercase UUID")
	}
	workspaceID := fields["workspaceId"]
	if !uuidLowerRe.MatchString(workspaceID) {
		return nil, errors.New("invalid workspaceId: expected lowercase UUID")
	}
	keyID := fields["keyId"]
	if !keyIDRe.MatchString(keyID) {
		return nil, errors.New("invalid keyId")
	}
	accountID := fields["accountId"]
	if !accountIDRe.MatchString(accountID) {
		return nil, errors.New("invalid accountId: expected 32 lowercase hex characters")
	}
	bucket := fields["bucket"]
	if !bucketRe.MatchString(bucket) {
		return nil, errors.New("invalid bucket name")
	}
	deliveryOrigin := fields["deliveryOrigin"]
	if err := validateDeliveryOrigin(deliveryOrigin); err != nil {
		return nil, err
	}

	platform := WindowsPlatform
	if rawPlatform, hasPlatform := fields["platform"]; hasPlatform {
		if rawPlatform != LinuxPlatform && rawPlatform != WindowsPlatform {
			return nil, errors.New("unsupported platform")
		}
		platform = rawPlatform
	}

	expectedBaseChannel := deliveryOrigin + "/api/v1/games/" + projectID + "/channels/stable"
	if runtime.GOARCH != "amd64" || platform != runtime.GOOS+"-x64" {
		return nil, errors.New("wrong platform")
	}
	expectedChannel := expectedBaseChannel + "?platform=" + platform
	channelURL := fields["channelUrl"]
	if channelURL != expectedBaseChannel && channelURL != expectedChannel {
		return nil, errors.New("invalid release channelUrl")
	}
	channelURL = expectedChannel

	launcherMetaURL := ""
	if rawMeta, hasMeta := fields["launcherMetaUrl"]; hasMeta {
		expectedMeta := deliveryOrigin + "/api/v1/games/" + projectID + "/launcher"
		if rawMeta != expectedMeta {
			return nil, errors.New("invalid launcherMetaUrl")
		}
		launcherMetaURL = rawMeta
	}

	pemStr := strings.TrimSpace(fields["publicKeyPem"])
	pubKey, fingerprint, err := ParseAndValidateRSAPublicKeyPEM(pemStr)
	if err != nil {
		return nil, err
	}

	brandName := ""
	if rawBrand, hasBrand := fields["brandName"]; hasBrand {
		if err := validateBrandName(rawBrand); err != nil {
			return nil, err
		}
		brandName = rawBrand
	}

	accent := ""
	if rawAccent, hasAccent := fields["accent"]; hasAccent {
		if !accentRe.MatchString(rawAccent) {
			return nil, errors.New("invalid accent color")
		}
		accent = rawAccent
	}

	template := ""
	if rawTemplate, hasTemplate := fields["template"]; hasTemplate {
		if _, ok := allowedTemplates[rawTemplate]; !ok {
			return nil, errors.New("invalid template")
		}
		template = rawTemplate
	}

	policy := DeliveryPolicy{
		DeliveryOrigin: deliveryOrigin,
		AccountID:      accountID,
		Bucket:         bucket,
		WorkspaceID:    workspaceID,
		ProjectID:      projectID,
	}

	return &Config{
		ProjectID:       projectID,
		WorkspaceID:     workspaceID,
		ChannelURL:      channelURL,
		PublicKeyPEM:    pemStr,
		PublicKey:       pubKey,
		KeyFingerprint:  fingerprint,
		KeyID:           keyID,
		DeliveryOrigin:  deliveryOrigin,
		AccountID:       accountID,
		Bucket:          bucket,
		BrandName:       brandName,
		Accent:          accent,
		Template:        template,
		LauncherMetaURL: launcherMetaURL,
		Platform:        platform,
		Policy:          policy,
	}, nil
}

// LoadFile reads and parses a Ting.Config.json file from disk, rejecting symlinks and oversized files.
func LoadFile(path string) (*Config, error) {
	info, err := os.Lstat(path)
	if err != nil {
		return nil, err
	}
	if info.Mode()&os.ModeSymlink != 0 {
		return nil, errors.New("configuration file must not be a symlink")
	}
	if !info.Mode().IsRegular() {
		return nil, errors.New("configuration path is not a regular file")
	}
	if info.Size() == 0 || info.Size() > MaxConfigBytes {
		return nil, errors.New("invalid configuration file size")
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	return Parse(data)
}

// ParseAndValidateRSAPublicKeyPEM validates an SPKI or PKCS#1 RSA public key (2048-4096 bits) and rejects private keys.
func ParseAndValidateRSAPublicKeyPEM(rawPEM string) (*rsa.PublicKey, string, error) {
	pemStr := strings.TrimSpace(rawPEM)
	if len(pemStr) == 0 || len(pemStr) > maxPemBytes {
		return nil, "", errors.New("a public signing key is required")
	}
	if strings.Contains(strings.ToUpper(pemStr), "PRIVATE KEY") {
		return nil, "", errors.New("a public signing key is required")
	}
	isSPKI := strings.HasPrefix(pemStr, "-----BEGIN PUBLIC KEY-----") && strings.HasSuffix(pemStr, "-----END PUBLIC KEY-----")
	isPKCS1 := strings.HasPrefix(pemStr, "-----BEGIN RSA PUBLIC KEY-----") && strings.HasSuffix(pemStr, "-----END RSA PUBLIC KEY-----")
	if !isSPKI && !isPKCS1 {
		return nil, "", errors.New("a public signing key is required")
	}

	block, rest := pem.Decode([]byte(pemStr))
	if block == nil || len(bytes.TrimSpace(rest)) != 0 {
		return nil, "", errors.New("invalid public signing key PEM")
	}

	var pub *rsa.PublicKey
	switch {
	case isSPKI && block.Type == "PUBLIC KEY":
		parsed, err := x509.ParsePKIXPublicKey(block.Bytes)
		if err != nil {
			return nil, "", errors.New("invalid SPKI public signing key")
		}
		rsaPub, ok := parsed.(*rsa.PublicKey)
		if !ok {
			return nil, "", errors.New("public signing key must be RSA")
		}
		pub = rsaPub
	case isPKCS1 && block.Type == "RSA PUBLIC KEY":
		rsaPub, err := x509.ParsePKCS1PublicKey(block.Bytes)
		if err != nil {
			return nil, "", errors.New("invalid PKCS#1 RSA public signing key")
		}
		pub = rsaPub
	default:
		return nil, "", errors.New("invalid public signing key block type")
	}

	bits := pub.N.BitLen()
	if bits < 2048 || bits > 4096 {
		return nil, "", errors.New("unsupported public signing key size")
	}

	spkiBytes, err := x509.MarshalPKIXPublicKey(pub)
	if err != nil {
		return nil, "", errors.New("unable to fingerprint public signing key")
	}
	sum := sha256.Sum256(spkiBytes)
	return pub, hex.EncodeToString(sum[:]), nil
}

func validateDeliveryOrigin(origin string) error {
	u, err := url.Parse(origin)
	if err != nil || u == nil {
		return errors.New("invalid deliveryOrigin")
	}
	if u.Scheme != "https" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return errors.New("deliveryOrigin must be an https origin without credentials, query, or fragment")
	}
	if u.Path != "" && u.Path != "/" {
		return errors.New("deliveryOrigin must not contain a path")
	}
	if u.Port() != "" {
		return errors.New("deliveryOrigin must use the default HTTPS port")
	}
	host := u.Hostname()
	if host == "" || strings.EqualFold(host, "localhost") || net.ParseIP(host) != nil {
		return errors.New("deliveryOrigin must use a public DNS hostname")
	}
	if origin != "https://"+host {
		return errors.New("deliveryOrigin must be canonical https://<host>")
	}
	return nil
}

func validateBrandName(brand string) error {
	if !utf8.ValidString(brand) {
		return errors.New("invalid brandName")
	}
	runes := utf8.RuneCountInString(brand)
	if runes < 1 || runes > 80 || brand != strings.TrimSpace(brand) {
		return errors.New("invalid brandName length or padding")
	}
	for _, r := range brand {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) {
			return errors.New("invalid brandName character")
		}
	}
	return nil
}

func decodeFlatStringObject(data []byte) (map[string]string, error) {
	dec := json.NewDecoder(bytes.NewReader(data))
	tok, err := dec.Token()
	if err != nil {
		return nil, errors.New("invalid JSON configuration")
	}
	delim, ok := tok.(json.Delim)
	if !ok || delim != '{' {
		return nil, errors.New("configuration must be a JSON object")
	}

	fields := make(map[string]string, len(allowedFields))
	for dec.More() {
		keyTok, err := dec.Token()
		if err != nil {
			return nil, errors.New("invalid JSON key in configuration")
		}
		key, ok := keyTok.(string)
		if !ok {
			return nil, errors.New("configuration keys must be strings")
		}
		if _, allowed := allowedFields[key]; !allowed {
			return nil, fmt.Errorf("unexpected configuration field %q", key)
		}
		if _, dup := fields[key]; dup {
			return nil, fmt.Errorf("duplicate configuration field %q", key)
		}
		valTok, err := dec.Token()
		if err != nil {
			return nil, errors.New("invalid JSON value in configuration")
		}
		val, ok := valTok.(string)
		if !ok {
			return nil, fmt.Errorf("configuration field %q must be a string", key)
		}
		fields[key] = val
	}

	endTok, err := dec.Token()
	if err != nil {
		return nil, errors.New("malformed JSON object in configuration")
	}
	if endDelim, ok := endTok.(json.Delim); !ok || endDelim != '}' {
		return nil, errors.New("expected end of JSON object")
	}
	if _, err := dec.Token(); err != io.EOF {
		return nil, errors.New("trailing data after JSON object")
	}
	return fields, nil
}
