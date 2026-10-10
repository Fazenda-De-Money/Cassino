package main

import "testing"

func TestValidateListenAddr(t *testing.T) {
	for _, ok := range []string{"127.0.0.1:8081", "localhost:8081", "[::1]:8081"} {
		if err := validateListenAddr(ok, false); err != nil {
			t.Fatalf("loopback válido rejeitado (%s): %v", ok, err)
		}
	}
	for _, bad := range []string{":8081", "172.20.0.10:8081", "8.8.8.8:8081", "127.0.0.1:0", "invalid"} {
		if err := validateListenAddr(bad, false); err == nil {
			t.Fatalf("esperava rejeição em modo estrito loopback para %q", bad)
		}
	}
	for _, privOK := range []string{"127.0.0.1:8081", "172.20.0.10:8081", "10.0.1.5:8081", ":8081"} {
		if err := validateListenAddr(privOK, true); err != nil {
			t.Fatalf("esperava aceite em modo privado para %q: %v", privOK, err)
		}
	}
	for _, privBad := range []string{"8.8.8.8:8081", "example.com:8081", ":0", ":70000"} {
		if err := validateListenAddr(privBad, true); err == nil {
			t.Fatalf("esperava rejeição mesmo em modo privado para %q", privBad)
		}
	}
}
