package shared

import "context"

// Current checks the signed inventory without staging the installation.
func Current(ctx context.Context, target, executable string, files []GameFile, managed map[string]string) (bool, error) {
	return unchanged(ctx, target, executable, files, managed)
}
