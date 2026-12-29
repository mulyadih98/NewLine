package auth

import (
	"testing"
	"time"
)

func TestPasswordHashing(t *testing.T) {
	hash, err := HashPassword("super-secret")
	if err != nil {
		t.Fatalf("HashPassword failed: %v", err)
	}
	if !CheckPassword(hash, "super-secret") {
		t.Fatal("expected password to match hash")
	}
	if CheckPassword(hash, "wrong-password") {
		t.Fatal("expected wrong password to fail")
	}
}

func TestTokenLifecycle(t *testing.T) {
	mgr := NewManager("test-secret-key", time.Hour)
	tok, err := mgr.GenerateToken("user-123", "dev@newline.local")
	if err != nil {
		t.Fatalf("GenerateToken failed: %v", err)
	}

	claims, err := mgr.ParseToken(tok)
	if err != nil {
		t.Fatalf("ParseToken failed: %v", err)
	}
	if claims.UserID != "user-123" || claims.Email != "dev@newline.local" {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	other := NewManager("different-secret", time.Hour)
	if _, err := other.ParseToken(tok); err == nil {
		t.Fatal("expected token signed with different secret to fail")
	}
}
