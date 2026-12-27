// Only a deliberate button click creates a request. Keep the custom instruction
// local to this selection, separate from the notes form and draft history.
export function setupRefine(t, submit) {
  const panel = document.getElementById("refine");
  const buttons = panel.querySelectorAll("[data-refine]");
  const instruction = document.getElementById("refine-instruction");
  const apply = panel.querySelector('[data-refine="custom"]');
  const counter = document.getElementById("instruction-count");
  const limit = document.getElementById("refine-limit");
  let selected;
  let maxInstruction;
  let disabled = true;

  function updateCustom() {
    // Match the API's Unicode code point limits, including emoji.
    const count = Array.from(instruction.value).length;
    const over = count > maxInstruction;
    counter.textContent = `${count} / ${maxInstruction}`;
    instruction.setAttribute("aria-invalid", String(over));
    apply.disabled = disabled || over || !instruction.value.trim();
  }

  function render(draft, config, busy) {
    if (draft !== selected) {
      selected = draft;
      instruction.value = "";
      document.getElementById("refine-options").open = false;
    }
    panel.hidden = !draft || !config;
    if (panel.hidden) return;
    const max = config.max_draft_length;
    const over = Array.from(draft.text).length > max;
    limit.hidden = !over;
    limit.textContent = over ? t("refineLimit")(max) : "";
    disabled = busy || over || !draft.text.trim();
    for (const button of buttons) button.disabled = disabled;
    instruction.disabled = disabled;
    maxInstruction = config.max_instruction_length;
    updateCustom();
  }

  instruction.addEventListener("input", updateCustom);
  for (const button of buttons) {
    button.addEventListener("click", () => {
      if (!selected || button.disabled) return;
      const style = button.dataset.refine;
      const payload = {
        action: "refine",
        draft: selected.text,
        style,
        locale: selected.locale,
      };
      if (style === "custom") payload.instruction = instruction.value;
      submit(payload);
    });
  }
  return { render };
}
