# ROADMAP — Evolução de Game Design, Fluxo e Game Feel (InnerCell)

> **Regra Central ([specs/00-visao-e-design-system.md](./specs/00-visao-e-design-system.md#L93)):**
> 1. **Mecanismo Biológico Primeiro:** Todo elo jogável parte da cadeia causal biológica descrita explicitamente antes do design de UI/interação.
> 2. **Nudge Visual como Centro do Fluxo:** O sistema de nudges visuais (3 camadas) deve ser planejado e resolvido como **Prioridade 1** antes de codificar o restante do roadmap.
> 3. **Rastreamento de Cascata:** Todo ajuste de fluxo que impactar Engine, telemetria, UI global ou outros níveis deve ter sua cascata registrada para atualização das specs relacionadas.
>
> **Restrições Técnicas ([AGENTS.md](./AGENTS.md)):** Zero dependências novas, Engine 100% pura (sem DOM/CSS), `viewBox="0 0 1200 700"`, Pointer Events + modo clique, validação com `npx tsc --noEmit` + `npm run build`.

---

## 1. Contexto & Diagnóstico Consolidado

### Pontos Fortes já Consolidados
- **Atmosfera e estética BioRender Vivo:** Imersão citoplasmática em SVG, trilha sonora ambiente com filtro passa-baixa dinâmico no `surge` (`SoundManager.ts`) e drag ghost fiel à geometria chave-fechadura (`InteractionManager.ts`).
- **Arco biológico completo no Nível 1:** Transição diáuxica (`glucose-intro`), transcrição basal vs. máxima (`crisis`), retroalimentação negativa (`surge`) e Modo Célula Autônoma (`autonomous`).
- **Arquitetura limpa:** Separação Engine/View respeitada e rubrica de 4 pilares em `AssessmentEngine.ts` (com modelo de Score + Escudo de 2 erros + 3 Vidas definido em `specs/01`).

### Decisões de Design Alinhadas com o Usuário
- **Sem divisão "Explorar vs. Arcade" na tela inicial:** Mantém-se uma única Missão Principal com tensão orgânica; o modo exploração/laboratório livre (`Sandbox / Mutantes`) é liberado como recompensa pós-conclusão junto do Modo Célula Autônoma.
- **Atmosfera celular reativa (cor/iluminação do background):** Modulação sutil da iluminação radial do citoplasma + vinheta periférica conforme `intracellularGlucose` e `atpReserve` (preservando contraste total das moléculas).
- **Banners e retorno didático enxutos:** Separar stingers conceituais curtos (~4–4,5s) do objetivo atual de 1 linha, e adicionar o chip-síntese da **porta lógica do operon** (`OPERON LAC: OFF / BASAL / ON 100%`) ao lado dos controles para eliminar a armadilha da dupla negação.

---

## 2. PRIORIDADE 1 (Pré-requisito) — Auditoria do Fluxo da Fase 1 & Arquitetura do Nudge Visual

> **Nenhum outro item do roadmap será codificado antes de fecharmos o fluxo e o sistema de Nudge Visual da Fase 1.**

### 2.1. Cadeia Biológica Real da Fase 1 (Mecanismo Antes da Mecânica)
1. **Ato 0 — Metabolismo Preferencial (`glucose-intro`):** *E. coli* consome glicose externa via sistema PTS; glicose alta inibe a Adenilato Ciclase (cAMP baixo → CAP inativa) e ausência de lactose mantém `LacI` bloqueando o Operador (`O`). **Resultado:** Operon *lac* `OFF`.
2. **Ato 1 — Transição Diáuxica & Liberação do Freio (`crisis` · Controle Negativo):** Glicose externa esgota; Adenilato Ciclase reativa e produz `cAMP`; lactose chega ao meio externo, mas não cruza a bicamada sozinha. Ao entrar pela permease `LacY`, a β-galactosidase basal converte parte em `Alolactose`, que altera a conformação de `LacI` (alosteria), liberando o Operador (`O`).
3. **Ato 2 — Recrutamento & Amplificação (`crisis` · Iniciação + Controle Positivo):**
   - `RNApol` central precisa do `Fator σ70` para reconhecer o Promotor (`P`). Sem `CAP-cAMP`, a transcrição é apenas **BASAL** (insuficiente).
   - `cAMP` liga-se a `CAP` → `CAP-cAMP` encaixa no Sítio CAP, dobra o DNA e estabiliza `RNApol-σ70` → **Transcrição MÁXIMA (100%)** de *lacZ, lacY, lacA*, produzindo β-galactosidase que cliva lactose em glicose + galactose.
4. **Ato 3 — Retroalimentação Negativa / Desligamento (`surge`):** Glicose intracelular acumula (≥ 85%) e lactose externa escasseia. Manter o operon no máximo desperdiça ATP.
   - Glicose alta inibe Adenilato Ciclase e a **Fosfodiesterase (`PDE`)** hidrolisa cAMP → AMP, desmontando `CAP-cAMP` (desliga controle positivo).
   - **Exclusão de Indutor:** `EIIA^Glc` desfosforilada trava fisicamente a permease `LacY`, cessando entrada de lactose e dissipando `Alolactose`.
   - Sem alolactose, `LacI` recupera a forma ativa e volta ao Operador (`O`), encerrando a transcrição → **Homeostase Estabilizada**.
5. **Ato 4 — Consolidação & Diagnóstico (`stabilized` → Trava de Saída):** Diagnóstico da Cepa Mutante #42 (*lacI⁻* constitutivo) + observação do ciclo completo no Modo Célula Autônoma (e futuro Laboratório de Mutantes).

### 2.2. Gargalos Críticos no Fluxo Atual da Fase 1 (O que precisa ser ajustado em Prioridade 1)
1. **Ato 0 (`glucose-intro`) sem transparência nem controle:** 6,5s de bloqueio total de interação (`LacView.ts:2333`) sem indicador de cena ou botão "Pular", parecendo travamento.
2. **Ato 1–2 (`crisis`) sem hierarquia visual de entrada:** Ao virar para `crisis`, o palco mostra simultaneamente `ext-lactose`, `ext-glucose`, `CAP`, `cAMP`, `RNApol`, `Fator σ` e `LacI`, enquanto `Pistas` nasce recolhido e não há nenhum nudge indicando por onde começar.
3. **Ato 1–2 — Descoberta e inspeção quebradas:** Todas as moléculas nascem marcadas como `discovered` (`LacEngine.ts:1508`) e ~21 notas vão direto ao Notebook, impedindo o clique curto de abrir o popup de inspeção (`InteractionManager.ts:385`).
4. **Ato 2 — Ordem de `RNApol-σ` vs. `CAP-cAMP` precisa ser guiada sem engessar:** O jogador pode (e deve!) vivenciar `TRANSCRIPTION_BASAL` se montar `RNApol-σ` antes de `CAP-cAMP`, mas o nudge precisa reagir dinamicamente ao estado atual (se já está em `BASAL`, apontar para `cAMP → CAP → Sítio CAP`; se já ligou `CAP-cAMP`, apontar para `Fator σ → RNApol`).
5. **Ato 3 (`surge`) — Sobrecarga súbita de 3 ações simultâneas:** `PDE` e `EIIA^Glc` aparecem abruptamente sem animação de entrada, e um único banner longo tenta explicar 3 passos de uma vez. O nudge precisa sequenciar visualmente 1 foco de cada vez (respeitando liberdade de ordem: se o jogador fizer `EIIA^Glc` antes de `PDE`, o nudge adapta instantaneamente para o elo restante).
6. **Retorno Didático & Banners:** Os dois chips (`Controle Negativo ATIVO/INIBIDO`) geram dupla negação sem o chip-síntese `OPERON LAC: OFF / BASAL / ON`, e banners de 8,5s se atropelam e misturam teoria com instrução.

### 2.3. Mapa Completo do Sistema de Nudge Visual (Prioridade 1 — Arquitetura Pura na Engine + Render na View)
> **Princípio arquitetural:** Uma função pura na `LacEngine` (ex.: `getNextBiologicalNudge(state)`) calcula qual é o próximo elo causal biológico pendente — retornando `{ stepId, sourceId, targetId, objectiveText, biologicalReason }` — sem depender de DOM. A `LacView` apenas renderiza as 3 camadas visuais.

| Estado Atual (`LacState`) | Elo Biológico Pendente | Nudge Camada 1 (6–8s) | Nudge Camada 2 (14–16s ou 2 erros) | Objetivo Fixo (1 linha) |
| :--- | :--- | :--- | :--- | :--- |
| `phase === 'glucose-intro'` | Observação da glicose preferencial | Barra de cena + pulso no fluxo de glicose | Botão `Pular ⏭` sempre acessível | `Observando metabolismo de glicose...` |
| `crisis` & `!lactoseOpen` | Importar lactose pela permease LacY | Pulso em `ext-lactose` | Arco pontilhado `ext-lactose → Canal de Lactose` | `Importe a lactose externa pelo Canal de Lactose` |
| `crisis` & `lactoseOpen` & `repressorBound` | Alosteria: Alolactose solta LacI | Pulso em `allolactose` | Arco `allolactose → LacI (Operador O)` | `Use a Alolactose para liberar o repressor LacI` |
| `crisis` & `!repressorBound` & `!rnapSigmaCrafted` & `!capCampBound` | Montar `CAP-cAMP` ou `RNApol-σ` (aceita ambos; guia primeiro para `cAMP + CAP` ou responde ao que o jogador iniciar) | Pulso em `camp` (ou `sigma` se já tem `capCampBound`) | Arco `camp → CAP` | `Combine cAMP + CAP para ativar o controle positivo` |
| `crisis` & `capCampCrafted` & `!capCampBound` | Encaixar `CAP-cAMP` no Sítio CAP | Pulso em `cap-camp` | Arco `cap-camp → Sítio CAP` | `Encaixe CAP-cAMP no Sítio CAP para dobrar o DNA` |
| `crisis` & `!repressorBound` & `!rnapSigmaCrafted` & `capCampBound` | Formar holoenzima `RNApol-σ` | Pulso em `sigma` | Arco `sigma → RNApol` | `Associe o Fator σ à RNApol para reconhecer o Promotor` |
| `crisis` & `rnapSigmaCrafted` & `!rnapBound` | Encaixar `RNApol-σ` no Promotor | Pulso em `rnap-sigma` | Arco `rnap-sigma → Promotor (P)` | `Leve RNApol-σ ao Promotor (P) para transcrever` |
| `crisis` & `transcriptionRate === 'BASAL'` | Amplificar transcrição basal com `CAP-cAMP` | Pulso em `camp` (ou `cap-camp`) | Arco `camp → CAP` (ou `cap-camp → Sítio CAP`) | `Transcrição basal fraca — ative CAP-cAMP no Sítio CAP` |
| `crisis` & `transcriptionRate === 'HIGH'` | Aguardar síntese de enzimas / glicose | Brilho positivo na tradução (sem nudge de ação) | — | `Transcrição máxima! Produzindo β-gal e glicose...` |
| `surge` & `capCampBound` | Desligar controle positivo com `PDE` | Spawn ping + pulso em `pde` | Arco `pde → Sítio CAP` | `1/3 · Use PDE no Sítio CAP para degradar cAMP` |
| `surge` & `!capCampBound` & `lactoseOpen` | Exclusão de Indutor com `EIIA^Glc` | Spawn ping + pulso em `eiia` | Arco `eiia → Canal de Lactose` | `2/3 · Trave o Canal de Lactose com EIIA^Glc` |
| `surge` & `!lactoseOpen` & `!repressorBound` | Religar `LacI` ao Operador (O) | Pulso em `laci` livre | Arco `laci → Operador (O)` | `3/3 · Encaixe LacI no Operador (O) para poupar ATP` |
| `stabilized` | Avançar para Trava de Saída / Autônomo | Pulso suave no CTA `Trava de Saída` | — | `Homeostase estabilizada! Avance para o diagnóstico` |

---

## 3. Matriz de Impactos em Cascata nas Specs (Revisão Obrigatória)

Ao executar a **Prioridade 1**, os seguintes ajustes em cascata devem ser repassados e sincronizados nas demais specs:

| Spec Afetada | Impacto em Cascata Identificado | Status de Sincronização |
| :--- | :--- | :--- |
| **[specs/00-visao-e-design-system.md](./specs/00-visao-e-design-system.md)** | Seção 8 (Mecanismo Biológico Primeiro + Nudge Visual em 3 camadas + Regra de Cascata) e tokens CSS de atmosfera celular reativa (`--cell-glow-*`). | ✅ Sincronizada |
| **[specs/01-arquitetura-e-avaliacao.md](./specs/01-arquitetura-e-avaliacao.md)** | Contrato puro `getNextBiologicalNudge(state)` na Engine e regra de **Nudge Visual sem penalidade** harmonizada com Score/Escudo/Vidas (Seção 7). | ✅ Sincronizada |
| **[specs/02-nivel-1-operon-lac.md](./specs/02-nivel-1-operon-lac.md)** | Reescrita em ordem **Mecanismo Biológico Primeiro (5 Atos)** + Tabela de Nudge Visual + Porta Lógica Didática + Catálogo completo (`PDE`, `EIIA^Glc`, `sigma` inicial) + `LacState` atual. | ✅ Sincronizada |
| **[specs/03-nivel-2-cromatina.md](./specs/03-nivel-2-cromatina.md)** | Pré-requisito explícito de expandir com Cadeia Biológica + Tabela de Nudges antes de codar `ChromatinEngine.ts`. | ✅ Sincronizada |
| **[specs/04-nivel-3-combinatorio.md](./specs/04-nivel-3-combinatorio.md)** | Pré-requisito explícito de expandir com Cadeia Biológica + Tabela de Nudges antes de codar `CombinatorialEngine.ts`. | ✅ Sincronizada |
| **[specs/05-nivel-4-pos-transcricional.md](./specs/05-nivel-4-pos-transcricional.md)** | Pré-requisito explícito de expandir com Cadeia Biológica + Tabela de Nudges antes de codar `PostTransEngine.ts`. | ✅ Sincronizada |
| **[specs/07-plano-gamefeel-homeostase-nivel1.md](./specs/07-plano-gamefeel-homeostase-nivel1.md)** | Marcada como histórico concluído (Fases A/B), apontando para `specs/00`, `specs/02` e `ROADMAP_GAMEPLAY.md`. | ✅ Sincronizada |

---

## 4. Fases Seguintes do Roadmap (Após Fechar Prioridade 1)

### Fase 2 — Clareza Visual, Atmosfera Reativa & Retorno Didático (Nível 1) — ✅ Concluída
- [x] **2.1. Implementação do Sistema de Nudge Visual (Prioridade 1 em código):** `getNextBiologicalNudge(state)` puro em `LacEngine.ts` + renderização das Camadas 1 (pulso) e 2 (arco pontilhado SVG) em `LacView.ts` + indicador fixo de Objetivo Atual (1 linha).
- [x] **2.2. Introdução Diáuxica transparente:** Barra de progresso da cena `glucose-intro` + botão `Pular ⏭`.
- [x] **2.3. Atmosfera celular reativa (background dinâmico):** Iluminação radial do citoplasma + vinheta periférica suave moduladas por `intracellularGlucose` e `atpReserve` (crise fria/estresse, operação ativa ciano-esmeralda, sobrecarga âmbar quente).
- [x] **2.4. Porta Lógica Didática + Banners Enxutos:** Adicionar chip-síntese `OPERON LAC: OFF / BASAL / ON 100%` com rótulos claros (`LacI · Freio`, `CAP-cAMP · Acelerador`) e enxugar `.concept-banner` (~4–4,5s focado em nomear o conceito).
- [x] **2.5. Restaurar Descoberta Progressiva + Inspeção voluntária:** Remover pré-descoberta total no `mount()`; descobrir silenciosamente no drag e garantir acesso direto ao card de inspeção ao tocar/selecionar.

### Fase 2.5 — Desafio de Homeostase (40s), Coerência Ambiental & HUD Focada (Nível 1) — ✅ Concluída
- [x] **2.6. Desafio de Homeostase pós-1º ciclo (`phase: 'challenge'`):** Exigir sustentar a glicose intracelular na faixa ideal (`35%–75%`) por **40s acumulados** sob ondas ambientais externas de 32s (transcrição basal insuficiente sozinha + freio proativo `>= 68%`), com splash `STAGE CLEAR!`, modal de briefing dedicado, contagem regressiva e **sem setas de descanso**, liberando `Célula Autônoma` apenas após vencer o desafio.
- [x] **2.7. Coerência estrita com Meio Externo & Regra da AC:** `ext-lactose`/`ext-glucose` só existem/abrem canais se concentração externa `> 1%`; `PDE` só desmonta `CAP-cAMP` quando a Adenilato Ciclase estiver inibida; nudges nunca sugerem ativação sem lactose externa; setas desaparecem imediatamente após chegada ao alvo.
- [x] **2.8. Reorganização da HUD & Banners sem Sobreposição:** Protagonismo do **Medidor de Glicose** (faixa ideal + pílula sincronizada no topo) + widget pronunciado na base; **Status + Foco** unificados no centro inferior; feedback híbrido (toast de canto na Etapa 1 e callouts SVG no Desafio 40s); **Pistas** migradas para aba dedicada dentro do **Notebook**.
- [x] **2.9. Evento Central do Boss (Trava de Saída):** Apresentar o splash `BOSS DETECTED!` seguido do desafio da Cepa Mutante #42 como evento central de destaque ao vencer o desafio de 40s.

### Fase 3 — Game Feel, Tensão e Recompensa — ✅ Concluída
- [x] **3.1. Snap magnético no drag ghost** (`InteractionManager.ts`).
- [x] **3.2. Recuo elástico (*recoil*) em erros didáticos** + distinção visual sutil entre zona testável e encaixe compatível.
- [x] **3.3. Entrada destacada (*spawn ping*)** para `PDE` e `EIIA^Glc` no início do `surge`.
- [x] **3.4. Micro-variação sonora (`±4%` pitch)** em `SoundManager.ts`.
- [x] **3.5. Score ao Vivo (Escudo + Vidas conforme `specs/01`) + Tela de Vitória detalhada** com breakdown dos 4 pilares, medalha (*Ouro / Prata / Bronze*) e frase diagnóstica.
- [x] **3.6. Compartilhamento de Resultados por Nível (`IntegrityHash.ts` + `ResultCardExporter.ts`):** identificação apenas por Nome (persistido localmente), exibição da tentativa atual com exportação sempre do melhor resultado em card PNG escuro (`1080×1350`) via Web Share API / download + cópia de resumo, com verificação dupla (código compacto `IC1-...` + chunk PNG `tEXt` JSON com SHA-256 em TS puro).

### Fase 4 — Rejogabilidade, Variantes, Polimento & Evolução do Boss
- [ ] **4.1. Modo Laboratório / Mutantes (Sandbox pós-fase):** Chaves ao vivo para `lacI⁻`, `Oᶜ`, `CAP⁻` e pulsos manuais de Glicose/Lactose.
- [ ] **4.2. Variantes da Fase 1:** Cenários avançados com moléculas mutantes de atividade reduzida e perfis ambientais externos variados.
- [x] **4.3. Evolução do Boss (Trava de Saída):** Confronto final evoluído para Laboratório Interativo da Cepa Mutante #42 (`LacBossEngine.ts` + teste de ricochete de `LacI*`, banca de pulsos de glicose/lactose e complementação com plasmídeos `CAP+`/`lacI+`/`Promotor P+`, além de atalhos de dev `?jump=boss|boss-lab|challenge|stageclear` + `Shift+B`).
- [ ] **4.4. Refinamento da cinética da AC:** Rever comportamento/histerese da Adenilato Ciclase quando a glicose cai abaixo do limiar baixo para refletir ainda mais fielmente o equilíbrio dinâmico de inibição por glicose.
- [ ] **4.5. Polimento de controles:** Zoom por `Ctrl + scroll` / duplo clique no palco + micro-dica no modo clique-para-selecionar.
- [ ] **4.6. Mapa de Campanha na Tela Inicial:** 4 níveis visíveis (Nível 1 ativo, Níveis 2–4 "Em breve") mantendo uma única entrada ("Iniciar Missão").
- [ ] **4.7. Leitor/Verificador Docente em Lote:** Utilitário para ler cards PNG (`tEXt: InnerCell-Result`) e códigos `IC1-...`, validar integridade SHA-256 e exportar planilha CSV de notas.
