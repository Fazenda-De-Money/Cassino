package model

import (
	"crypto/subtle"
	"errors"
	"fmt"
	"sort"
)

var (
	// ErrModelVersionMismatch indica ausência ou conflito da versão exata requerida para replay/recovery.
	ErrModelVersionMismatch = errors.New("model: exact model_version required or missing")
	// ErrSpecDigestMismatch indica divergência entre o spec_digest persistido e o modelo registrado.
	ErrSpecDigestMismatch = errors.New("model: spec_digest mismatch for pinned version")
)

// Versions lista as versões registradas em ordem lexicográfica para um identificador de modelo.
func (r *Registry) Versions(id string) []string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	vers := r.models[id]
	if len(vers) == 0 {
		return nil
	}
	out := make([]string, 0, len(vers))
	for v := range vers {
		out = append(out, v)
	}
	sort.Strings(out)
	return out
}

// LatestVersion retorna a versão mais recente registrada para id.
func (r *Registry) LatestVersion(id string) (string, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	v, ok := r.latest[id]
	if !ok || v == "" {
		return "", ErrModelNotFound
	}
	return v, nil
}

// ResolveVersion resolve a versão solicitada (ou latest se requestedVersion == "") e retorna o modelo e a versão fixada.
func (r *Registry) ResolveVersion(id, requestedVersion string) (MathModel, string, error) {
	m, err := r.Get(id, requestedVersion)
	if err != nil {
		return nil, "", err
	}
	_, ver, _ := m.Identity()
	return m, ver, nil
}

// GetPinned recupera exclusivamente a versão exata solicitada e verifica spec_digest em tempo constante.
// Seguindo o padrão Temporal GetVersion, recusa qualquer fallback silencioso para latest durante recovery/replay.
func (r *Registry) GetPinned(id, version, expectedSpecDigest string) (MathModel, error) {
	if id == "" || version == "" {
		return nil, fmt.Errorf("%w: id=%q version=%q", ErrModelVersionMismatch, id, version)
	}
	if expectedSpecDigest == "" {
		return nil, fmt.Errorf("%w: empty expectedSpecDigest", ErrSpecDigestMismatch)
	}

	r.mu.RLock()
	versions, ok := r.models[id]
	var m MathModel
	if ok {
		m = versions[version]
	}
	r.mu.RUnlock()

	if m == nil {
		return nil, fmt.Errorf("%w: %s@%s not registered", ErrModelVersionMismatch, id, version)
	}
	_, _, gotDigest := m.Identity()
	if len(gotDigest) != len(expectedSpecDigest) ||
		subtle.ConstantTimeCompare([]byte(gotDigest), []byte(expectedSpecDigest)) != 1 {
		return nil, fmt.Errorf("%w: %s@%s got %s want %s", ErrSpecDigestMismatch, id, version, gotDigest, expectedSpecDigest)
	}
	return m, nil
}
