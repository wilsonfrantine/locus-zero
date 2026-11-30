# 07 — Plano de Ação: Game Feel, Títulos Conceituais e Homeostase Dinâmica (Nível 1)

> **Status: Histórico Concluído (Fases A e B).** As diretrizes vigentes de fluxo (Mecanismo Biológico Primeiro, Nudge Visual em 3 camadas, Porta Lógica Didática, Atmosfera Reativa e Descoberta Progressiva) foram consolidadas em [specs/00-visao-e-design-system.md](./00-visao-e-design-system.md), [specs/02-nivel-1-operon-lac.md](./02-nivel-1-operon-lac.md) e [ROADMAP_GAMEPLAY.md](../ROADMAP_GAMEPLAY.md).

Este plano organiza as melhorias de experiência do jogador (**InnerCell — Nível 1: Operon *lac***) em **duas fases claras**:
- **Fase A (Implementação Imediata):** destravar o fluxo tátil, adicionar feedback visual/sonoro ("game juice"), liberar a vivência real da Transcrição Basal e introduzir **títulos conceituais animados** que marcam cada marco biológico.
- **Fase B (Iteração Seguinte, após testar a Fase A):** motor dinâmico de homeostase, plot twist por acúmulo de glicose, mecânica de desligamento da cadeia e modo de visualização autônoma do operon *lac*.

Todas as alterações seguem as regras de [AGENTS.md](../AGENTS.md): **zero dependências novas**, **Engine 100% pura** (sem DOM/CSS) e validação com `npx tsc --noEmit` + `npm run build`.

---

## Fase A — Fluxo Sem Atrito, Game Feel e Títulos Conceituais (Implementar Agora)

### A1. Remover o bloqueio de modais antes do arraste
- **Problema atual:** Clicar em uma molécula não escaneada impede o arraste e abre um modal de foco obrigatório. Isso gera 8–10 interrupções em poucos minutos.
- **Mudança:**
  - Em `InteractionManager.ts`: permitir iniciar o drag mesmo quando `discovered === false`. Ao iniciar o arraste de uma molécula ainda não descoberta, emitir `interaction:discover` (descoberta silenciosa: registra no Notebook, toca som de scan, remove o halo e exibe o token voando para o Notebook sem abrir modal).
  - Manter o **clique curto (tap)** para abrir o popup de foco quando o jogador quiser inspecionar/ler detalhes voluntariamente (incluindo `ext-lactose` e `ext-glucose`).

### A2. Drag Ghost fiel à geometria SVG + Feedback Magnético
- **Problema atual:** Durante o arraste, a peça vira um círculo genérico com texto, escondendo a geometria chave-fechadura no momento do encaixe.
- **Mudança:**
  - Em `InteractionManager.ts`: quando o elemento arrastado for um nó SVG contendo `.mol-visual`, clonar esse grupo visual dentro do ghost (com `scale(1.08)` e drop-shadow suave), preservando a silhueta exata da proteína/molécula.
  - Em `animations.css` + `InteractionManager.ts`: destacar o recorte do DNA (`[data-drop-hover="true"]`) com brilho suave e pulso sutil ao aproximar uma peça compatível.

### A3. Liberar o Fator σ para permitir vivenciar a Transcrição Basal
- **Problema atual:** `sigmaAvailable` só libera após `lactoseOpen && capCampBound`, impedindo que o jogador experimente `TRANSCRIPTION_BASAL` (30%) no fluxo natural.
- **Mudança:**
  - Em `LacEngine.ts`: disponibilizar `sigma` desde o estado inicial (`sigmaAvailable: true`), permitindo montar `RNApol-σ` a qualquer momento.
  - Resultado pedagógico e lúdico: o jogador que remove `LacI` e encaixa `RNApol-σ` sem `CAP-cAMP` vê a **Transcrição Basal** funcionando de verdade (1 ribossomo lento, mRNA fraco, homeostase em 30%) e sente a necessidade natural de ativar `CAP-cAMP` para chegar a 100%.
  - Atualizar a pista correspondente em `LacView.ts` para refletir que o `Fator σ` já está disponível no citoplasma.

### A4. Títulos Conceituais Animados (Stingers Biológicos no Palco)
- **Objetivo:** Marcar com clareza e impacto visual cada conceito biológico conquistado, sem pausar nem bloquear o jogador.
- **Design visual:**
  - Banner/callout translúcido e elegante no topo-centro do palco (`pointer-events: none`), com animação de entrada/saída (~2.4s), cor semântica por categoria (controle negativo, controle positivo, enzima, alerta) e dois níveis de texto:
    - **Título conceitual em caixa alta** (ex.: `REPRESSÃO DESATIVADA`)
    - **Subtítulo curto de mecanismo** (ex.: `Alosteria no LacI · Operador liberado`)
- **Mapa de eventos → títulos conceituais:**

| Evento (`eventCode`) | Título Conceitual | Subtítulo de Mecanismo | Tom |
| :--- | :--- | :--- | :--- |
| `LACTOSE_INFLUX` | **INFLUXO DE LACTOSE** | Permease aberta · Alolactose formada | `small-molecule` |
| `ALLOSTERIC_SHIFT` | **REPRESSÃO DESATIVADA** | Alosteria no LacI · Controle negativo liberado | `repressor` |
| `COMPLEX_FORMED` | **ATIVADOR MONTADO** | Complexo CAP-cAMP ativado | `activator` |
| `CAP_CAMP_BOUND` | **CONTROLE POSITIVO ATIVADO** | CAP-cAMP dobra o DNA e recruta a RNApol | `activator` |
| `RNAP_SIGMA_FORMED` | **HOLOENZIMA MONTADA** | RNApol + Fator σ reconhece o Promotor | `enzyme` |
| `TRANSCRIPTION_BASAL` | **TRANSCRIÇÃO BASAL** | Expressão fraca sem o ativador CAP-cAMP | `warning` |
| `TRANSCRIPTION_HIGH` | **INDUÇÃO MÁXIMA ATIVADA** | Transcrição acelerada de *lacZ · lacY · lacA* | `success` |
| `GLUCOSE_DROP` | **REPRESSÃO CATABÓLICA** | Glicose inibe Adenilato Ciclase · cAMP cai | `warning` |
| `LACTOSE_CLOSED` | **REPRESSÃO RESTAURADA** | Sem alolactose · LacI volta ao Operador | `repressor` |

### A5. Micro-Juice Visual, Sonoro e Affordances Mobile
- **Áudio (`SoundManager.ts`):**
  - Mapear `RNAP_SIGMA_FORMED` para `playCraft()` (atualmente fica mudo).
  - Adicionar micro-som sutil de proximidade ao entrar em hover de drop zone compatível (opcional/discreto).
- **Animações (`LacView.ts` + `animations.css`):**
  - Explosão leve de partículas SVG (6 pontos radiais, 450ms) nos eventos de crafting (`COMPLEX_FORMED`, `RNAP_SIGMA_FORMED`) e de liberação alostérica (`ALLOSTERIC_SHIFT`).
  - Micro-tremor físico no `LacI` durante `BUMP_REPRESSOR` para dar peso à colisão com a `RNApol`.
- **Affordances Mobile (`LacView.ts` + `animations.css`):**
  - Manter `.channel-name-label` discretamente visível (`opacity: 0.72`) mesmo antes de hover/clique, garantindo clareza em telas sensíveis ao toque.
  - Descer levemente a posição inicial de `ext-lactose` e `ext-glucose` (`y: 52` em vez de `34`) para evitar sobreposição com o `StatusHUD` em viewports menores.

---

## Fase B — Homeostase Dinâmica, Desligamento e Célula Autônoma (Próxima Iteração)

Documentada desde já para orientar as decisões arquiteturais da Fase A:

1. **Simulação contínua na `LacEngine` (`tick(dtMs)`):**
   - Introduzir variáveis numéricas puras no `LacState`: `intracellularGlucose` (0–100), `atpReserve` (0–100) e `phase` (`'crisis' | 'surge' | 'stabilized' | 'autonomous'`).
   - Durante `TRANSCRIPTION_HIGH`, a β-galactosidase traduzida converte lactose em glicose gradualmente, elevando a reserva energética em tempo real.
2. **Plot Twist de Homeostase (`HOMEOSTASIS_SURGE`):**
   - Ao atingir alta concentração de glicose intracelular (~85%), dispara o título conceitual **`SOBRECARGA DE GLICOSE`** e a retroalimentação negativa entra em cena: manter o operon no máximo agora desperdiça ATP e a glicose acumulada começa a inibir a Adenilato Ciclase.
3. **Mecânica de Desligamento da Cadeia:**
   - Elementos dedicados para desligar o sistema de forma intencional (ex.: fechamento do canal de lactose + esgotamento/conversão da alolactose devolvendo `LacI` ao Operador + dissociação de `CAP-cAMP`), culminando no título **`HOMEOSTASE ESTABILIZADA`**.
4. **Modo Célula Autônoma (Recompensa Final):**
   - Ao concluir a fase, um botão/estado opcional **"Observar Célula Autônoma"** permite assistir ao operon *lac* ligar e desligar sozinho em ciclo contínuo conforme ondas de lactose e glicose entram e são metabolizadas — consolidando a visão sistêmica do mecanismo.

---

## Arquivos Afetados na Fase A

| Arquivo | Alterações Planejadas |
| :--- | :--- |
| `src/core/types.ts` | Adicionar evento `interaction:discover` (ou `silent` em `interaction:scan`) no `EventMap`. |
| `src/core/InteractionManager.ts` | Permitir arraste imediato sem bloquear em `discovered === false`; clonar `.mol-visual` no drag ghost. |
| `src/core/SoundManager.ts` | Mapear `RNAP_SIGMA_FORMED` para `playCraft()` e dar suporte ao evento de descoberta silenciosa. |
| `src/levels/level1-lac/LacEngine.ts` | Liberar `sigmaAvailable: true` no estado inicial para tornar `TRANSCRIPTION_BASAL` acessível no fluxo normal. |
| `src/levels/level1-lac/LacView.ts` | Descoberta silenciosa no drag; componente de títulos conceituais animados (stingers); partículas SVG de crafting/alosteria; tremor no `LacI` em `BUMP_REPRESSOR`; ajuste de posição de `ext-lactose`/`ext-glucose`. |
| `src/styles/animations.css` | Keyframes dos títulos conceituais, partículas de burst, tremor do `LacI`, visibilidade base de `.channel-name-label` e destaque magnético de drop zones. |
| `src/styles/layout.css` | Estilização do overlay de títulos conceituais (`.concept-banner`). |

---

## Critérios de Pronto (Fase A & Fase B)
- [x] Arrastar qualquer molécula funciona no primeiro gesto (sem modal bloqueante), mantendo clique curto para inspeção.
- [x] Ghost de arraste preserva o formato geométrico SVG real da molécula.
- [x] É possível experimentar `TRANSCRIPTION_BASAL` antes de ativar `CAP-cAMP`.
- [x] Títulos conceituais animados aparecem de forma fluida e não bloqueante nos marcos biológicos.
- [x] Motor contínuo de homeostase + acúmulo de glicose intracelular (`LacEngine.tick`).
- [x] Plot twist `HOMEOSTASIS_SURGE` por acúmulo de glicose + desligamento ativo da cadeia (`Canal de Lactose` → `LacI` no `Operador (O)`).
- [x] Modo Célula Autônoma para observar o ciclo completo do operon *lac* em tempo real.
- [x] `npx tsc --noEmit` e `npm run build` compilam sem erros.
