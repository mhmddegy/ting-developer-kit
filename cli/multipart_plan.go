package main

import (
	"encoding/json"
	"errors"
	"flag"
	"io"
)

// R2-compatible arithmetic only. This does not create an upload or authorize storage access.
const multipartMinPart int64 = 5 * 1024 * 1024
const multipartPreferredPart int64 = 8 * 1024 * 1024
const multipartMaxParts int64 = 10000
const multipartUnit int64 = 1024 * 1024
const multipartMaxPart int64 = 5 * 1024 * 1024 * 1024

func validateServerPlan(totalBytes, partBytes, partCount int64) (multipartPlan, error) {
	if totalBytes < 1 || totalBytes > maxPrepareBytes {
		return multipartPlan{}, errors.New("multipart size must be between 1 byte and 150 GB")
	}
	if partBytes < multipartMinPart || partBytes > multipartMaxPart || partBytes%multipartUnit != 0 {
		return multipartPlan{}, errors.New("multipart part size outside valid bounds")
	}
	expectedCount := (totalBytes + partBytes - 1) / partBytes
	if expectedCount > multipartMaxParts || partCount != expectedCount {
		return multipartPlan{}, errors.New("multipart part count mismatch")
	}
	return multipartPlan{TotalBytes: totalBytes, PartBytes: partBytes, PartCount: partCount}, nil
}

type multipartPlan struct {
	TotalBytes int64 `json:"totalBytes"`
	PartBytes  int64 `json:"partBytes"`
	PartCount  int64 `json:"partCount"`
}
type multipartRange struct {
	Number int64 `json:"number"`
	Offset int64 `json:"offset"`
	Size   int64 `json:"size"`
}

func planMultipart(size int64) (multipartPlan, error) {
	if size < 1 || size > maxPrepareBytes {
		return multipartPlan{}, errors.New("multipart size must be between 1 byte and 150 GB")
	}
	minimum := (size + multipartMaxParts - 1) / multipartMaxParts
	part := ((minimum + multipartUnit - 1) / multipartUnit) * multipartUnit
	if part < multipartPreferredPart {
		part = multipartPreferredPart
	}
	if part > multipartMaxPart {
		return multipartPlan{}, errors.New("multipart part exceeds provider limit")
	}
	return multipartPlan{TotalBytes: size, PartBytes: part, PartCount: (size + part - 1) / part}, nil
}
func (p multipartPlan) part(number int64) (multipartRange, error) {
	if number < 1 || number > p.PartCount {
		return multipartRange{}, errors.New("part number outside plan")
	}
	offset := (number - 1) * p.PartBytes
	size := min(p.PartBytes, p.TotalBytes-offset)
	return multipartRange{Number: number, Offset: offset, Size: size}, nil
}
func runMultipartPlan(args []string, out io.Writer) error {
	flags := flag.NewFlagSet("multipart-plan", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	size := flags.Int64("size", 0, "object size in bytes (1 to 150 GB)")
	part := flags.Int64("part", 0, "optional one-based part number")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if flags.NArg() != 0 {
		return errors.New("provide -size and optional -part")
	}
	plan, err := planMultipart(*size)
	if err != nil {
		return err
	}
	selectedPart := false
	flags.Visit(func(f *flag.Flag) {
		if f.Name == "part" {
			selectedPart = true
		}
	})
	if !selectedPart {
		return json.NewEncoder(out).Encode(plan)
	}
	selected, err := plan.part(*part)
	if err != nil {
		return err
	}
	return json.NewEncoder(out).Encode(struct {
		multipartPlan
		Part multipartRange `json:"part"`
	}{plan, selected})
}
