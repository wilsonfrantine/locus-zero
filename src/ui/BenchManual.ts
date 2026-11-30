import type { EventBus } from '../core/EventBus';
import type { InvestigativeClue, MoleculeId, MoleculeSpec, NotebookNote } from '../core/types';

export interface BenchManualOptions {
  bus: EventBus;
  getCurrentLevelId: () => string;
}

/**
 * Gaveta lateral "Just-in-Time" exibindo fichas técnicas das moléculas escaneadas.
 * Destaca automaticamente a ficha relevante após 2 erros consecutivos.
 */
export class BenchManual {
  private readonly bus: EventBus;
  private readonly getCurrentLevelId: () => string;
  private readonly backdropEl: HTMLElement;
  private readonly drawerEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly entriesTabBtn: HTMLButtonElement;
  private readonly cluesTabBtn: HTMLButtonElement;
  private readonly entriesCountEl: HTMLElement;
  private readonly cluesCountEl: HTMLElement;
  private readonly unsubscribers: Array<() => void> = [];

  private entries: MoleculeSpec[] = [];
  private contextNotes: NotebookNote[] = [];
  private clues: InvestigativeClue[] = [];
  private highlightedClueId: string | null = null;
  private activeTab: 'entries' | 'clues' = 'entries';
  private highlightedId: MoleculeId | null = null;
  private isOpen = false;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.isOpen) {
      this.close();
    }
  };

  constructor(container: HTMLElement, options: BenchManualOptions) {
    this.bus = options.bus;
    this.getCurrentLevelId = options.getCurrentLevelId;

    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'bench-manual-backdrop';
    this.backdropEl.dataset.open = 'false';

    this.drawerEl = document.createElement('aside');
    this.drawerEl.className = 'bench-manual';
    this.drawerEl.dataset.open = 'false';
    this.drawerEl.setAttribute('role', 'dialog');
    this.drawerEl.setAttribute('aria-modal', 'true');
    this.drawerEl.setAttribute('aria-label', 'Notebook');
    this.drawerEl.innerHTML = `
      <div class="bench-manual__header">
        <div>
          <h2 class="bench-manual__title">Notebook</h2>
          <p class="bench-manual__subtitle">Fichas celulares e pistas investigativas</p>
        </div>
        <button type="button" class="bench-manual__close" aria-label="Fechar Notebook">&times;</button>
      </div>
      <div class="manual-tabs" role="tablist" aria-label="Seções do Notebook">
        <button type="button" class="manual-tab" role="tab" data-tab="entries" aria-selected="true">
          Fichas <span class="manual-tab__count" data-count="entries">0</span>
        </button>
        <button type="button" class="manual-tab" role="tab" data-tab="clues" aria-selected="false">
          Pistas <span class="manual-tab__count" data-count="clues">0/0</span>
        </button>
      </div>
      <div class="bench-manual__body"></div>
    `;

    this.bodyEl = this.drawerEl.querySelector('.bench-manual__body') as HTMLElement;
    this.entriesTabBtn = this.drawerEl.querySelector('[data-tab="entries"]') as HTMLButtonElement;
    this.cluesTabBtn = this.drawerEl.querySelector('[data-tab="clues"]') as HTMLButtonElement;
    this.entriesCountEl = this.drawerEl.querySelector('[data-count="entries"]') as HTMLElement;
    this.cluesCountEl = this.drawerEl.querySelector('[data-count="clues"]') as HTMLElement;
    const closeBtn = this.drawerEl.querySelector('.bench-manual__close') as HTMLButtonElement;

    this.entriesTabBtn.addEventListener('click', () => {
      this.activeTab = 'entries';
      this.render();
    });
    this.cluesTabBtn.addEventListener('click', () => {
      this.activeTab = 'clues';
      this.render();
    });
    closeBtn.addEventListener('click', () => this.close());
    this.backdropEl.addEventListener('click', () => this.close());
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribers.push(
      this.bus.on('pool:updated', ({ molecules }) => {
        this.setEntries(molecules);
      }),
      this.bus.on('notebook:note', (note) => {
        if (!this.contextNotes.some((n) => n.id === note.id)) {
          this.contextNotes = [...this.contextNotes, note];
          this.render();
          this.emitCount();
        }
      }),
      this.bus.on('clues:updated', ({ clues }) => {
        this.clues = clues;
        this.render();
      }),
      this.bus.on('clues:highlight', ({ clueId }) => {
        this.highlightedClueId = clueId;
        this.render();
      }),
      this.bus.on('manual:hint', ({ moleculeId }) => {
        this.highlightEntry(moleculeId ?? null);
      }),
      this.bus.on('feedback:action', (feedback) => {
        if (!feedback.valid && feedback.hintMoleculeId) {
          this.highlightEntry(feedback.hintMoleculeId);
        }
      }),
    );

    container.append(this.backdropEl, this.drawerEl);
    this.render();
  }

  setEntries(molecules: MoleculeSpec[]): void {
    this.entries = molecules.filter((m) => m.discovered);
    this.render();
    this.emitCount();
  }

  private emitCount(): void {
    this.bus.emit('notebook:count', {
      count: this.entries.length + this.contextNotes.length,
    });
  }

  highlightEntry(moleculeId: MoleculeId | null): void {
    this.highlightedId = moleculeId;
    this.render();
  }

  open(focusMoleculeId?: MoleculeId): void {
    if (focusMoleculeId) {
      this.highlightedId = focusMoleculeId;
    }
    this.isOpen = true;
    this.backdropEl.dataset.open = 'true';
    this.drawerEl.dataset.open = 'true';
    this.render();

    this.bus.emit('manual:opened', {
      levelId: this.getCurrentLevelId(),
      moleculeId: this.highlightedId ?? undefined,
    });
  }

  close(): void {
    this.isOpen = false;
    this.backdropEl.dataset.open = 'false';
    this.drawerEl.dataset.open = 'false';
    this.bus.emit('manual:closed', { levelId: this.getCurrentLevelId() });
  }

  private render(): void {
    const entriesTotal = this.entries.length + this.contextNotes.length;
    const solvedClues = this.clues.filter((c) => c.solved).length;
    this.entriesCountEl.textContent = String(entriesTotal);
    this.cluesCountEl.textContent = `${solvedClues}/${this.clues.length}`;
    this.entriesTabBtn.setAttribute('aria-selected', this.activeTab === 'entries' ? 'true' : 'false');
    this.cluesTabBtn.setAttribute('aria-selected', this.activeTab === 'clues' ? 'true' : 'false');

    this.bodyEl.innerHTML = '';

    if (this.activeTab === 'clues') {
      if (this.clues.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'manual-empty';
        empty.textContent = 'Nenhuma pista investigativa disponível nesta fase ainda.';
        this.bodyEl.appendChild(empty);
        return;
      }

      for (const clue of this.clues) {
        const card = document.createElement('article');
        card.className = 'manual-card manual-clue-card';
        card.dataset.solved = clue.solved ? 'true' : 'false';
        if (this.highlightedClueId === clue.id && !clue.solved) {
          card.dataset.highlighted = 'true';
        }
        card.innerHTML = `
          <div class="manual-card__head">
            <span class="manual-card__code">${clue.solved ? '✓' : '?'} ${this.escapeHtml(clue.tag)}</span>
            <span class="manual-card__role">${clue.solved ? 'Resolvida' : 'Investigar'}</span>
          </div>
          <h3 class="manual-card__name">${this.escapeHtml(clue.shortText)}</h3>
          <p class="manual-card__text">${this.escapeHtml(clue.detailText)}</p>
        `;
        this.bodyEl.appendChild(card);
      }
      return;
    }

    if (this.entries.length === 0 && this.contextNotes.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'manual-empty';
      empty.textContent =
        'Nenhuma anotação ainda. Clique em moléculas, canais, genes ou enzimas na célula para registrar tudo aqui.';
      this.bodyEl.appendChild(empty);
      return;
    }

    for (const entry of this.entries) {
      const card = document.createElement('article');
      card.className = 'manual-card';
      if (this.highlightedId === entry.id) {
        card.dataset.highlighted = 'true';
      }

      card.innerHTML = `
        <div class="manual-card__head">
          <span class="manual-card__code">${this.escapeHtml(entry.label)}</span>
          <span class="manual-card__role">${this.escapeHtml(entry.role)}</span>
        </div>
        <h3 class="manual-card__name">${this.escapeHtml(entry.fullName)}</h3>
        <p class="manual-card__text">${this.escapeHtml(entry.manualEntry)}</p>
      `;
      this.bodyEl.appendChild(card);
    }

    for (const note of this.contextNotes) {
      const card = document.createElement('article');
      card.className = 'manual-card';
      card.innerHTML = `
        <div class="manual-card__head">
          <span class="manual-card__code">${this.escapeHtml(note.tag)}</span>
          <span class="manual-card__role">Célula</span>
        </div>
        <h3 class="manual-card__name">${this.escapeHtml(note.title)}</h3>
        <p class="manual-card__text">${this.escapeHtml(note.description)}</p>
      `;
      this.bodyEl.appendChild(card);
    }
  }

  private escapeHtml(text: string): string {
    return text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
    this.backdropEl.remove();
    this.drawerEl.remove();
  }
}
