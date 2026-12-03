/**
 * TaskChute Plus のルーチン設定モーダル（.routine-edit-modal）に「不定期」オプションを追加する。
 * TaskChute 本体のファイルは書き換えず、モーダルが開いたときだけ DOM を軽く拡張する。
 * - 「不定期」を選ぶと「有効」チェックボックスが自動で外れる。
 * - 定期タイプ（日ごと・週ごと等）を選び直すと「有効」チェックボックスが自動でオンになる。
 * - モーダルを開いた時点で「有効」が外れているときは、初期選択を「不定期」にそろえる。
 */

export const IRREGULAR_ROUTINE_VALUE = "irregular";

export interface RoutineModalState {
  selectedType: string;
  enabled: boolean;
  lastRegularType: string;
}

/** ルーチンタイプ（プルダウン）を変えたときの新しい状態。 */
export function nextRoutineStateOnTypeChange(
  nextType: string,
  lastRegularType: string
): RoutineModalState {
  if (nextType === IRREGULAR_ROUTINE_VALUE) {
    return {
      selectedType: IRREGULAR_ROUTINE_VALUE,
      enabled: false,
      lastRegularType: lastRegularType || "daily",
    };
  }
  return {
    selectedType: nextType,
    enabled: true,
    lastRegularType: nextType || lastRegularType || "daily",
  };
}

/** 「有効」チェックボックスを手動で変えたときの新しい状態。不定期のまま有効オンにされたら直前の定期タイプへ戻す。 */
export function nextRoutineStateOnEnabledChange(
  currentType: string,
  enabled: boolean,
  lastRegularType: string
): RoutineModalState {
  if (enabled && currentType === IRREGULAR_ROUTINE_VALUE) {
    const restored = lastRegularType && lastRegularType !== IRREGULAR_ROUTINE_VALUE ? lastRegularType : "daily";
    return {
      selectedType: restored,
      enabled: true,
      lastRegularType: restored,
    };
  }
  return {
    selectedType: currentType,
    enabled,
    lastRegularType:
      currentType && currentType !== IRREGULAR_ROUTINE_VALUE ? currentType : lastRegularType || "daily",
  };
}

function findEnabledCheckbox(modalEl: HTMLElement): HTMLInputElement | null {
  const groups = Array.from(modalEl.querySelectorAll<HTMLElement>(".form-group"));
  for (const group of groups) {
    if (group.classList.contains("routine-chip-panel") || group.querySelector(".routine-monthday-select")) {
      continue;
    }
    const checkbox = group.querySelector<HTMLInputElement>(":scope > input[type='checkbox']");
    if (checkbox) return checkbox;
  }
  return null;
}

/** 1 つの .routine-edit-modal に「不定期」選択肢と連動イベントを組み込む。 */
export function enhanceRoutineEditModal(modalEl: HTMLElement, irregularLabel: string): boolean {
  if (modalEl.dataset.dayspannIrregularBound === "1") return false;
  const select = modalEl.querySelector<HTMLSelectElement>("select.form-input");
  const enabledCheckbox = findEnabledCheckbox(modalEl);
  if (!select || !enabledCheckbox) return false;

  modalEl.dataset.dayspannIrregularBound = "1";

  let lastRegularType =
    select.value && select.value !== IRREGULAR_ROUTINE_VALUE ? select.value : "daily";

  if (!Array.from(select.options).some((opt) => opt.value === IRREGULAR_ROUTINE_VALUE)) {
    select.createEl("option", {
      value: IRREGULAR_ROUTINE_VALUE,
      text: irregularLabel,
    });
  }

  let syncing = false;
  if (!enabledCheckbox.checked) {
    syncing = true;
    select.value = IRREGULAR_ROUTINE_VALUE;
    select.dispatchEvent(new Event("change"));
    syncing = false;
  }

  select.addEventListener("change", () => {
    if (syncing) return;
    syncing = true;
    const next = nextRoutineStateOnTypeChange(select.value, lastRegularType);
    lastRegularType = next.lastRegularType;
    if (enabledCheckbox.checked !== next.enabled) {
      enabledCheckbox.checked = next.enabled;
      enabledCheckbox.dispatchEvent(new Event("change"));
    }
    syncing = false;
  });

  enabledCheckbox.addEventListener("change", () => {
    if (syncing) return;
    syncing = true;
    const next = nextRoutineStateOnEnabledChange(select.value, enabledCheckbox.checked, lastRegularType);
    lastRegularType = next.lastRegularType;
    if (select.value !== next.selectedType) {
      select.value = next.selectedType;
      select.dispatchEvent(new Event("change"));
    }
    syncing = false;
  });

  return true;
}

/** body 直下のモーダル追加を監視し、TaskChute のルーチン設定モーダルが開いたら自動で拡張する。 */
export function observeRoutineEditModals(
  doc: Document,
  getIrregularLabel: () => string
): () => void {
  const applyToNode = (node: Node): void => {
    if (!node.instanceOf(HTMLElement)) return;
    const tryEnhance = (): boolean => {
      const modals: HTMLElement[] = [];
      if (node.classList.contains("routine-edit-modal")) modals.push(node);
      modals.push(...Array.from(node.querySelectorAll<HTMLElement>(".routine-edit-modal")));
      if (!modals.length) return false;
      let done = true;
      for (const modal of modals) {
        if (!enhanceRoutineEditModal(modal, getIrregularLabel()) && modal.dataset.dayspannIrregularBound !== "1") {
          done = false;
        }
      }
      return done;
    };
    if (!tryEnhance() && node.classList.contains("modal-container")) {
      // Modal.open() が containerEl を body へ追加した直後に onOpen() が DOM を組み立てるケースを拾う。
      window.requestAnimationFrame(() => {
        tryEnhance();
      });
    }
  };

  for (const existing of Array.from(doc.querySelectorAll<HTMLElement>(".routine-edit-modal"))) {
    enhanceRoutineEditModal(existing, getIrregularLabel());
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const added of Array.from(mutation.addedNodes)) {
        applyToNode(added);
      }
    }
  });
  observer.observe(doc.body, { childList: true });
  return () => observer.disconnect();
}
