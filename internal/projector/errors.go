// Package projector implementa um projetor puro e determinístico que converte
// SyntheticOutcome em envelopes EventBook v1 e operações visuais canônicas VisualOp v1.
package projector

import "errors"

var (
	// ErrInvalidOutcome indica entrada sintética inconsistente ou incompleta.
	ErrInvalidOutcome = errors.New("projector: invalid synthetic outcome")
	// ErrUnsupportedModel indica modelo não suportado pelo catálogo congelado.
	ErrUnsupportedModel = errors.New("projector: unsupported model")
	// ErrInvalidBetParams indica parâmetros de aposta fora da allowlist do modelo.
	ErrInvalidBetParams = errors.New("projector: invalid bet parameters")
	// ErrInvalidStake indica aposta fora dos limites ou não múltipla de 100 minor units.
	ErrInvalidStake = errors.New("projector: invalid stake minor units")
	// ErrNumericSafety indica inteiro fora do intervalo seguro JavaScript (Number.MAX_SAFE_INTEGER) ou overflow.
	ErrNumericSafety = errors.New("projector: numeric value exceeds JS safe integer bounds")
	// ErrPayoutMismatch indica divergência entre multiplicador, stake e payout_minor autoritativo.
	ErrPayoutMismatch = errors.New("projector: payout mismatch with stake and multiplier")
	// ErrInvalidOption indica opção de projeção inválida.
	ErrInvalidOption = errors.New("projector: invalid projection option")
	// ErrSchemaViolation indica violação estrutural de campos ou bounds do contrato V1.
	ErrSchemaViolation = errors.New("projector: schema contract violation")
	// ErrSemanticViolation indica violação semântica da Camada B.
	ErrSemanticViolation = errors.New("projector: semantic invariant violation")
	// ErrUnknownField indica presença de campo extra não permitido pelo contrato estrito.
	ErrUnknownField = errors.New("projector: unknown or forbidden JSON field")
	// ErrUnknownOp indica operação visual com kind desconhecido.
	ErrUnknownOp = errors.New("projector: unknown visual op kind")
	// ErrSecretLeak indica tentativa de injeção de segredo, PII ou moeda real/fiat.
	ErrSecretLeak = errors.New("projector: forbidden secret, internal field, or non-FCRED currency")
	// ErrDuplicateKey indica chave JSON duplicada no mesmo objeto.
	ErrDuplicateKey = errors.New("projector: duplicate JSON key")
)
