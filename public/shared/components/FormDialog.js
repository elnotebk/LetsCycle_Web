import { el } from "../utils/dom.js";

/**
 * Modal formulir buatan sendiri (elemen <dialog>), dipakai untuk alamat, ulasan, resi,
 * penarikan saldo, dan CRUD admin.
 *
 * fields: [{ name, label, type: text|number|textarea|select|file|checkbox, value, options, required, hint, placeholder, maxlength }]
 *         atau { name, control: { elements, value } } untuk kontrol buatan sendiri (mis. CityPinFields).
 * onSubmit(values, files) boleh melempar { fieldErrors: {name: pesan} } atau Error biasa.
 * Promise selesai dengan hasil onSubmit, atau null bila dibatalkan.
 */
export class FormDialog {
    static open({ title, description = "", fields, submitLabel = "Simpan", onSubmit, danger = false }) {
        return new Promise((resolve) => {
            const dialog = el("dialog", "w-[min(560px,calc(100vw-32px))] rounded-[24px] border border-[#E1E8DC] bg-white p-0 text-ink shadow-[0_24px_60px_rgba(38,50,56,0.25)] backdrop:bg-[rgba(38,50,56,0.45)]", "", { "aria-labelledby": "form-dialog-title" });
            const form = el("form", "grid max-h-[calc(100vh-48px)] grid-rows-[auto_minmax(0,1fr)_auto]", "", { novalidate: true });

            const header = el("div", "grid gap-1 border-b border-[#E1E8DC] px-6 py-4");
            header.append(el("h2", "text-[18px] font-extrabold text-ink", title, { id: "form-dialog-title" }));
            if (description) header.append(el("p", "whitespace-pre-line text-[13px] leading-[1.6] text-[#5B6661]", description));

            const body = el("div", "grid gap-4 overflow-y-auto px-6 py-5");
            for (const field of fields) body.append(...(field.control ? field.control.elements : [FormDialog.#field(field)]));
            const status = el("p", "rounded-[10px] bg-[#FBEDEC] px-3 py-2.5 text-[13px] font-semibold text-[#8F342F] empty:hidden", "", { role: "alert" });
            body.append(status);

            const footer = el("div", "flex flex-wrap justify-end gap-2.5 border-t border-[#E1E8DC] px-6 py-4");
            const cancel = el("button", "lc-btn-secondary", "Batal", { type: "button" });
            const submit = el("button", danger ? "lc-btn bg-[#C0392B] text-white hover:bg-[#A93226]" : "lc-btn-primary", submitLabel, { type: "submit" });
            footer.append(cancel, submit);

            form.append(header, body, footer);
            dialog.append(form);

            let result = null;
            cancel.addEventListener("click", () => dialog.close());
            form.addEventListener("submit", async (event) => {
                event.preventDefault();
                status.textContent = "";
                FormDialog.#showErrors(form, {});
                const values = {};
                const files = {};
                for (const field of fields) {
                    if (field.control) {
                        values[field.name] = field.control.value;
                        continue;
                    }
                    const input = form.elements[field.name];
                    if (field.type === "checkbox") values[field.name] = input.checked;
                    else if (field.type === "file") files[field.name] = input.files[0] ?? null;
                    else values[field.name] = String(input.value ?? "").trim();
                }
                const missing = Object.fromEntries(fields
                    .filter((field) => field.required && field.type !== "file" && field.type !== "checkbox" && !values[field.name])
                    .map((field) => [field.name, `${field.label} wajib diisi.`]));
                if (Object.keys(missing).length) {
                    FormDialog.#showErrors(form, missing);
                    return;
                }

                submit.disabled = true;
                submit.textContent = "Menyimpan...";
                try {
                    result = (await onSubmit(values, files)) ?? true;
                    dialog.close();
                } catch (error) {
                    if (error?.fieldErrors) FormDialog.#showErrors(form, error.fieldErrors);
                    else status.textContent = error?.message ?? "Terjadi kesalahan.";
                } finally {
                    submit.disabled = false;
                    submit.textContent = submitLabel;
                }
            });
            dialog.addEventListener("close", () => {
                dialog.remove();
                resolve(result);
            });

            document.body.append(dialog);
            dialog.showModal();
            form.querySelector("input:not([type=hidden]), textarea, select")?.focus();
        });
    }

    static #field({ name, label, type = "text", value = "", options = [], hint = "", placeholder = "", maxlength = null, accept = "image/jpeg,image/png,image/webp", min = null, step = null }) {
        const id = `dialog-${name}`;
        if (type === "checkbox") {
            const wrapper = el("label", "flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] font-semibold text-ink", "", { for: id });
            const input = el("input", "h-5 w-5 accent-[#3A7D44]", "", { id, name, type: "checkbox" });
            input.checked = Boolean(value);
            wrapper.append(input, document.createTextNode(label));
            return wrapper;
        }
        const wrapper = el("div", "lc-field");
        wrapper.append(el("label", "lc-label", label, { for: id }));
        let input;
        if (type === "textarea") {
            input = el("textarea", "lc-input", "", { id, name, placeholder, maxlength });
            input.value = value ?? "";
        } else if (type === "select") {
            input = el("select", "lc-input", "", { id, name });
            for (const option of options) {
                const element = new Option(option.label, String(option.value));
                if (String(option.value) === String(value)) element.selected = true;
                input.append(element);
            }
        } else if (type === "file") {
            input = el("input", "lc-input py-2.5 file:mr-3 file:rounded-[8px] file:border-0 file:bg-soft file:px-3 file:py-1.5 file:font-bold file:text-[#2F6A38]", "", { id, name, type: "file", accept });
        } else {
            input = el("input", "lc-input", "", { id, name, type, placeholder, maxlength, min, step, inputmode: type === "number" ? "numeric" : null });
            input.value = value ?? "";
        }
        wrapper.append(input);
        if (hint) wrapper.append(el("span", "lc-hint", hint));
        wrapper.append(el("span", "lc-field-error", "", { "data-field-error": name, id: `${id}-error` }));
        return wrapper;
    }

    static #showErrors(form, errors) {
        form.querySelectorAll("[data-field-error]").forEach((node) => {
            node.textContent = errors[node.dataset.fieldError] ?? "";
            const input = form.elements[node.dataset.fieldError];
            if (input?.setAttribute) input.setAttribute("aria-invalid", String(Boolean(errors[node.dataset.fieldError])));
        });
    }
}

/** Galat validasi per kolom untuk dilempar dari onSubmit. */
export function fieldErrors(errors) {
    return Object.assign(new Error("Periksa kembali isian."), { fieldErrors: errors });
}
