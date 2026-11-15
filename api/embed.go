package api

import _ "embed"

//go:embed game-engine-openapi.yaml
var GameEngineOpenAPI []byte

//go:embed sim-report-openapi.yaml
var SimReportOpenAPI []byte
