package ledger

import (
	"fmt"
	"testing"

	"github.com/google/uuid"
)

func TestSortedUniqueUUIDs_CanonicalOrderAndDedup(t *testing.T) {
	u1 := uuid.MustParse("00000000-0000-0000-0000-000000000001")
	u2 := uuid.MustParse("7fffffff-0000-0000-0000-000000000002")
	u3 := uuid.MustParse("ffffffff-ffff-ffff-ffff-ffffffffffff")

	got := sortedUniqueUUIDs([]uuid.UUID{u3, u1, u2, u1, u3})
	if len(got) != 3 || got[0] != u1 || got[1] != u2 || got[2] != u3 {
		t.Fatalf("unexpected sortedUniqueUUIDs result: %v", got)
	}
	if empty := sortedUniqueUUIDs(nil); len(empty) != 0 {
		t.Fatalf("expected empty slice for nil input, got %v", empty)
	}
}

func BenchmarkSortedUniqueUUIDs(b *testing.B) {
	for _, n := range []int{2, 16, 64, 256} {
		input := make([]uuid.UUID, n)
		for i := 0; i < n; i++ {
			input[i] = uuid.New()
		}
		b.Run(fmt.Sprintf("n=%d", n), func(b *testing.B) {
			b.ReportAllocs()
			for i := 0; i < b.N; i++ {
				res := sortedUniqueUUIDs(input)
				if len(res) == 0 {
					b.Fatal("empty")
				}
			}
		})
	}
}
