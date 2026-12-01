# 01 — Arquitetura Técnica e Sistema de Avaliação

## 1. Stack Tecnológica
- **Core:** TypeScript (strict mode), HTML5, CSS3 (Grid/Flexbox + CSS Custom Properties).
- **Build Tool:** Vite (template `vanilla-ts`) para desenvolvimento rápido e build estático leve (fácil hospedagem gratuita no GitHub Pages, Vercel ou Netlify).
- **Zero Dependências Pesadas:** Não usar React, Vue, Phaser ou bibliotecas de física. O DOM + SVG nativo controlado por TypeScript garante controle total sobre animações CSS e código limpo para manutenção.
- **Armazenamento Local:** `localStorage` para persistir o progresso do aluno e a telemetria caso ele recarregue a página.

## 2. Estrutura de Pastas
```text
locus-zero/
├── index.html
├── specs/                        # Documentos de especificação
├── src/
│   ├── main.ts                   # Ponto de entrada e inicialização
│   ├── core/
│   │   ├── types.ts              # Interfaces globais (Molecule, LevelState, Telemetry)
│   │   ├── EventBus.ts           # Pub/Sub simples para desacoplar Engine da UI
│   │   ├── InteractionManager.ts # Drag & Drop (Pointer Events) + Modo Clique-Alvo
│   │   ├── IntegrityHash.ts      # SHA-256 puro, código compacto IC1 e payload verificável
│   │   └── AssessmentEngine.ts   # Telemetria silenciosa, cálculo de nota e melhor resultado
│   ├── levels/
│   │   ├── LevelInterface.ts     # Contrato base que todo nível deve implementar
│   │   ├── level1-lac/
│   │   │   ├── LacEngine.ts      # Lógica biológica pura (sem DOM)
│   │   │   ├── LacView.ts        # Renderização SVG e animações do Nível 1
│   │   │   └── lacData.ts        # Textos do Manual de Bancada e Mutação de Saída
│   │   └── ... (demais níveis seguem o mesmo padrão)
│   ├── ui/
│   │   ├── MolecularPool.ts      # Barra inferior "Pistas" (lotes progressivos + consulta)
│   │   ├── BenchManual.ts        # Gaveta lateral "Notebook" (ícones fechado/aberto)
│   │   ├── StatusHUD.ts          # Barra superior de saúde celular, zoom, áudio e progresso
│   │   ├── ResultCardExporter.ts # Card PNG escuro em Canvas 2D + chunk tEXt + Web Share
│   │   └── ReportModal.ts        # Resumo consolidado ao concluir a campanha (futuro)
│   └── styles/
│       ├── tokens.css            # Paleta semântica e tipografia (ver spec 00)
│       ├── animations.css        # Movimento browniano, colisões e transições
│       └── layout.css            # Responsividade Desktop/Mobile
```
3. Regra de Ouro: Separação Biologia vs. Visual
Camada Engine (*Engine.ts): TypeScript 100% puro. Nunca importa document, window ou manipula classes CSS. Recebe ações biológicas (ex.: applyMolecule(moleculeId, targetZoneId)) e retorna um novo estado imutável + um evento semântico (ex.: STERIC_HINDRANCE, ALLOSTERIC_SHIFT, TRANSCRIPTION_ACTIVE).

Camada View (*View.ts): Escuta o novo estado emitido pela Engine e atualiza atributos data-state nos elementos SVG (ex.: repressorEl.dataset.state = 'detached'), delegando as transições visuais ao CSS.

4. Contratos Principais (src/core/types.ts)
```TypeScript
export type MoleculeId = string;
export type ZoneId = string;

export interface MoleculeSpec {
  id: MoleculeId;
  label: string;          // Curto: "LacI", "cAMP", "RNAP"
  fullName: string;       // Para o Manual: "Proteína Repressora LacI"
  role: 'activator' | 'repressor' | 'enzyme' | 'small-molecule' | 'epigenetic';
  summary: string;        // 2 linhas para o card de Scan
  manualEntry: string;    // Explicação técnica curta para o Manual
  discovered: boolean;
}

export interface ActionFeedback {
  valid: boolean;
  eventCode: string;      // Ex: 'BUMP_REPRESSOR', 'COMPLEX_FORMED'
  message: string;        // Feedback curto na tela
  hintMoleculeId?: MoleculeId; // Destaca ficha no Manual se houver erro repetido
}

export interface LevelTelemetry {
  levelId: string;
  startTime: number;
  endTime?: number;
  validActions: number;
  invalidActions: number;     // Tentativas de força bruta ou erro conceitual
  manualOpens: number;        // Consultas ao Manual de Bancada
  mutationAttempts: number;   // Tentativas na Trava de Saída (1 = acertou de primeira)
  completed: boolean;
}
```
5. Interação Responsiva (InteractionManager.ts)
Viewport Adaptativa: O palco SVG principal usa viewBox="0 0 1200 700" com preserveAspectRatio="xMidYMid meet", garantindo que o DNA e as moléculas escalem sem distorção em monitores, tablets ou celulares em modo paisagem/retrato. Em telas baixas (`max-height: 500px`), `StatusHUD` e `MolecularPool` se compactam em barras finas para evitar qualquer sobreposição com o DNA; em portrait estreito (`max-width: 600px`), o palco preserva legibilidade e exibe aviso discreto sugerindo rotação para paisagem sem bloquear o uso vertical.

Duplo Modo de Interação:

Drag & Drop: Implementado via Pointer Events (pointerdown, pointermove, pointerup) com setPointerCapture para funcionar perfeitamente com mouse e toque. Durante o arraste (`dragging`), as animações brownianas das peças devem ser pausadas (`animation-play-state: paused`) e todas as zonas de encaixe/alvo devem usar áreas de colisão generosas (`<circle>` transparente maior que o desenho visual) para evitar falhas no toque ou em alvos em movimento.

Acessibilidade / Mobile: Tocar uma molécula no Pool Molecular a deixa "selecionada" (borda brilhante); tocar em um sítio válido no DNA executa o encaixe sem precisar arrastar.

6. Avaliação Invisível (AssessmentEngine.ts)
Sem backend obrigatório: o app avalia o aluno localmente e gera um comprovante verificável para entrega no Moodle/Classroom.

Rubrica Automática (0 a 100 pontos por nível, média final 0 a 10)
Resolução da Crise Celular (50 pts): Concedidos ao estabilizar a célula no nível.

Precisão Experimental (20 pts): Começa em 20 pts; desconta 2 pts por cada tentativa inválida após as 2 primeiras (permite exploração inicial sem punição, mas penaliza força bruta). Mínimo: 4 pts.

Autonomia / Uso do Manual (10 pts): Abrir o Manual não é punido na 1ª vez por ficha (incentiva leitura). A partir de 4 aberturas repetidas no mesmo nível, desconta 2 pts por abertura. Mínimo: 4 pts.

Trava de Saída — Desafio de Mutação (20 pts):

Acerto de 1ª tentativa: 20 pts.

Acerto na 2ª tentativa: 12 pts.

3ª ou mais tentativas: 6 pts.

Entrega para o Professor (Comprovante por Nível e Resumo Consolidado)
- **Compartilhamento por Nível (`ResultCardExporter.ts` + `IntegrityHash.ts`):** Ao concluir um nível, o aluno visualiza na Tela de Vitória os dados da **tentativa atual** e informa apenas seu **Nome Completo** (salvo localmente em `localStorage` para reutilização nos níveis seguintes, sem reter dados sensíveis).
- **Melhor Resultado Preservado:** O `AssessmentEngine.ts` persiste em `bestResults` o melhor desempenho obtido em cada nível; ao clicar em **Compartilhar Resultado**, o comprovante exportado reflete sempre o **melhor resultado** do aluno no nível (exibindo aviso na tela caso a tentativa atual seja inferior).
- **Card PNG Escuro + Metadados Verificáveis:** O card (`1080×1350`) é renderizado em HTML5 Canvas 2D com tema escuro *InnerCell*, contendo nome, medalha, nota (`/100`), 4 pilares, tentativas, tempo, diagnóstico e resumo de erros. Em smartphones compatíveis, o botão **Compartilhar Resultado** aciona a Web Share API (`navigator.share` com arquivo `.png` + texto); em desktop/fallback, baixa o `.png` diretamente e oferece o botão **Copiar resumo**.
- **Verificação em Camada Dupla (SHA-256 em TS puro):**
  1. **Código compacto visível (`IC1-...`)** no rodapé do card e no texto-resumo, vinculando nome normalizado + nível + pilares + tentativa + tempo em segundos via SHA-256 puro (`src/core/IntegrityHash.ts`), garantindo verificação mesmo se apps como WhatsApp comprimirem a imagem.
  2. **Chunk PNG `tEXt` (`InnerCell-Result`)** embutido antes de `IEND` com o JSON estruturado completo (`innercell-level-result/v1`) em ASCII escapado (`\uXXXX`), permitindo futura leitura em lote e exportação para CSV sem OCR quando o arquivo `.png` for entregue intacto (Classroom, Moodle ou e-mail).
- **Resumo Consolidado Final (`ReportModal.ts`):** Previsto para a conclusão dos 4 níveis da campanha, reunindo o desempenho global e nota média (0 a 10).

---

## 7. Modelo Definido de Score ao Vivo, Vidas e Maestria
*Decisão consolidada para implementação:*

- **Score ao Vivo com Escudo de Exploração + 3 Vidas:**
  - **Escudo inicial (2 erros):** os 2 primeiros erros na fase são protegidos pelo escudo de exploração (não descontam pontos nem consomem vidas).
  - **3 Vidas após o escudo:** do 3º ao 5º erro no mesmo fluxo, cada erro desconta pontos do score visível e consome 1 vida (`3 → 2 → 1 → 0`).
  - **Game Over (5º erro / 0 vidas):** ao perder as 3 vidas, a fase exibe tela de **Game Over** com reinício imediato da fase e incremento do contador de tentativas (`attempts`).
- **Trava de Saída como Bônus:** ao estabilizar a célula, o aluno já visualiza o score obtido na fase; o Desafio de Mutação concede **pontos de bônus** (ex.: `+20 pts` na 1ª tentativa, `+12 pts` na 2ª, `+6 pts` na 3ª+), sem punir a nota base da simulação.
- **Aprendizado por Maestria com Transparência:** repetição livre permitida para consolidar o aprendizado, registrando no histórico/comprovante o número de tentativas da fase (ex.: `Concluído na 2ª tentativa`) e enviando sempre o **melhor resultado** ao compartilhar.
- **Nudge Visual Sem Penalidade (Regra de Fluxo — `specs/00` Seção 8):**
  - Cada `*Engine.ts` pode expor um método puro `getNextBiologicalNudge(state): BiologicalNudge | null` retornando `{ stepId, sourceId, targetId, objectiveText, biologicalReason }` sem qualquer dependência de DOM.
  - O acionamento automático dos nudges visuais (Camada 0 diegética, Camada 1 pulso após ~6–8s e Camada 2 arco guia após ~14–16s ou 2 erros consecutivos) é um mecanismo de **clareza de fluxo e acessibilidade**: **nunca desconta pontos do score nem consome vidas**. Apenas ações inválidas após o escudo de 2 erros e reaberturas repetidas do manual impactam a rubrica.

### Itens ainda em análise para fases futuras
- **Leitor/Verificador Docente em Lote:** ferramenta estática ou script para ler uma pasta de cards `.png` (`tEXt: InnerCell-Result`) e/ou códigos `IC1-...`, validar o SHA-256 e gerar CSV de notas.
- **Variação determinística por semente:** embaralhar alternativas ou variar cepas mutantes equivalentes.
- **Diagnóstico conceitual por `eventCode`:** recomendações personalizadas por tipo de erro no relatório final.
- **Selo de investigação experimental:** reconhecimento qualitativo para experimentos de contraste (ex.: testar Canal de Glicose).
