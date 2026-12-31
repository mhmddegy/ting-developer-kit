package main

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestMultipartPlans(t *testing.T) {
	for _, size := range []int64{1, multipartPreferredPart, multipartPreferredPart + 1, multipartPreferredPart * multipartMaxParts, multipartPreferredPart*multipartMaxParts + 1, maxPrepareBytes} {
		plan, err := planMultipart(size)
		if err != nil {
			t.Fatalf("size %d: %v", size, err)
		}
		if plan.PartCount < 1 || plan.PartCount > multipartMaxParts || plan.PartBytes < multipartPreferredPart || plan.PartBytes > multipartMaxPart {
			t.Fatalf("invalid plan: %+v", plan)
		}
		first, err := plan.part(1)
		if err != nil || first.Offset != 0 || first.Size != min(plan.PartBytes, size) {
			t.Fatalf("first: %+v %v", first, err)
		}
		last, err := plan.part(plan.PartCount)
		if err != nil || last.Size < 1 || last.Size > plan.PartBytes || last.Offset+last.Size != size {
			t.Fatalf("last: %+v %v", last, err)
		}
		if _, err := plan.part(0); err == nil {
			t.Fatal("accepted part zero")
		}
		if _, err := plan.part(plan.PartCount + 1); err == nil {
			t.Fatal("accepted part past end")
		}
	}
	for _, size := range []int64{-1, 0, maxPrepareBytes + 1} {
		if _, err := planMultipart(size); err == nil {
			t.Fatalf("accepted size %d", size)
		}
	}
	plan, _ := planMultipart(multipartPreferredPart*multipartMaxParts + 1)
	if plan.PartBytes != 9*multipartUnit {
		t.Fatalf("part did not grow: %+v", plan)
	}
}
func TestMultipartPlanCommand(t *testing.T) {
	var out bytes.Buffer
	if err := runMultipartPlan([]string{"-size", "125000000000", "-part", "9935"}, &out); err != nil {
		t.Fatal(err)
	}
	var result struct {
		multipartPlan
		Part multipartRange `json:"part"`
	}
	if err := json.Unmarshal(out.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if result.PartCount != 9935 || result.Part.Offset+result.Part.Size != result.TotalBytes {
		t.Fatalf("unexpected output: %s", out.String())
	}
	for _, args := range [][]string{{"-size", "1", "-part", "0"}, {"-size", "1", "-part", "-1"}, {"-size", "1", "-part", "2"}, {"-size", "0"}, {"-size", "1", "extra"}} {
		if err := runMultipartPlan(args, &bytes.Buffer{}); err == nil {
			t.Fatalf("accepted %v", args)
		}
	}
}

func TestValidateServerPlanAdaptiveAndLegacy(t *testing.T) {
	// Adaptive 64 MiB for 150 GB -> 2,236 parts
	p64, err := validateServerPlan(150_000_000_000, 64*multipartUnit, 2236)
	if err != nil || p64.PartCount != 2236 || p64.PartBytes != 64*multipartUnit {
		t.Fatalf("expected valid 64 MiB plan, got %+v err=%v", p64, err)
	}
	// Adaptive 32 MiB for 512 MiB -> 16 parts
	if _, err := validateServerPlan(512*multipartUnit, 32*multipartUnit, 16); err != nil {
		t.Fatalf("expected valid 32 MiB plan: %v", err)
	}
	// Legacy 15 MiB for 150 GB -> 9,537 parts
	if _, err := validateServerPlan(150_000_000_000, 15*multipartUnit, 9537); err != nil {
		t.Fatalf("expected valid legacy 15 MiB plan: %v", err)
	}
	// Legacy 8 MiB for 16 MiB -> 2 parts
	if _, err := validateServerPlan(16*multipartUnit, 8*multipartUnit, 2); err != nil {
		t.Fatalf("expected valid legacy 8 MiB plan: %v", err)
	}
	// Invalid cases: misaligned, too small, count mismatch, >10000 parts
	for _, bad := range [][3]int64{
		{150_000_000_000, 64 * multipartUnit, 9537},
		{100_000_000, 4 * multipartUnit, 24},
		{100_000_000, 9 * 1024 * 1024 + 1, 11},
		{150_000_000_000, 8 * multipartUnit, 17882},
	} {
		if _, err := validateServerPlan(bad[0], bad[1], bad[2]); err == nil {
			t.Fatalf("expected rejection for %+v", bad)
		}
	}
}
