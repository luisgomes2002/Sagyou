# Teste da janela transparente

Protótipo da spec `docs/specs/2026-12-09-terminal-fleet.md`. Não faz parte do app.

```bash
# Linux (X11 + openbox + picom em Docker)
docker build -t sagyou-transparency-check apps/desktop/scripts/transparency-check
docker run --rm sagyou-transparency-check

# Windows: automático (--opaque e --acrylic para comparar) ou à mão (--manual)
node_modules/electron/dist/electron.exe apps/desktop/scripts/transparency-check/main.cjs
```

Há uma janela vermelha pura atrás: o pixel do meio diz se a janela deixa ver através.

## Resultados (2026-12-09, Electron 39.8.10)

| | pixel | borda / encaixe | maximizar, minimizar |
| --- | --- | --- | --- |
| Linux opaca | `#878789` | arrastar a borda redimensiona; aceita meia tela | ok |
| Linux transparente | `#87080a` (vê através) | arrastar a borda redimensiona; aceita meia tela | ok |
| Windows opaca | `#878789` | `WS_THICKFRAME` presente | ok |
| Windows transparente | `#87080a` (vê através) | **sem `WS_THICKFRAME`** | ok |
| Windows acrílico | `#870b0d` (vê através) | `WS_THICKFRAME` presente | ok |

Limites do teste Linux: X11 apenas (não cobre Wayland), `--disable-gpu`, com
`--enable-transparent-visuals` (o app precisa ligar a mesma chave), e o openbox não tem gesto de
encaixar.

**Windows: pendente do teste à mão** (arrastar bordas e cantos, encaixar na lateral, Win+setas, e
ver se o acrílico fica sólido quando a janela perde o foco).
