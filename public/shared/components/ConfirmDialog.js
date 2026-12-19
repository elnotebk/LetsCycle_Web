/**
 * Dialog konfirmasi buatan sendiri (bukan window.confirm) memakai elemen <dialog>.
 * Mengembalikan Promise<boolean>: true bila pengguna menekan tombol konfirmasi.
 */
export class ConfirmDialog {
    static open({ title, message, confirmLabel = "Hapus", cancelLabel = "Batal", danger = true }) {
        return new Promise((resolve) => {
            const dialog = document.createElement("dialog");
            dialog.className = "w-[min(440px,calc(100vw-32px))] rounded-[14px] border border-[#E1E8DC] bg-white p-0 text-ink shadow-[0_24px_60px_rgba(38,50,56,0.25)] backdrop:bg-[rgba(38,50,56,0.45)]";
            dialog.setAttribute("aria-labelledby", "confirm-dialog-title");

            const body = document.createElement("div");
            body.className = "grid gap-2 p-6";
            const heading = document.createElement("h2");
            heading.id = "confirm-dialog-title";
            heading.className = "text-[18px] font-extrabold text-ink";
            heading.textContent = title;
            const text = document.createElement("p");
            text.className = "text-[14px] leading-[1.55] text-[#5B6661]";
            text.textContent = message;
            body.append(heading, text);

            const actions = document.createElement("div");
            actions.className = "flex justify-end gap-2.5 border-t border-[#E1E8DC] bg-paper px-6 py-4";
            const cancel = ConfirmDialog.#button(cancelLabel, "border border-[#E1E8DC] bg-white text-ink hover:bg-soft");
            const confirm = ConfirmDialog.#button(confirmLabel, danger
                ? "bg-[#8F342F] text-white hover:bg-[#7A2E29]"
                : "bg-primary text-white hover:bg-[#2F6A38]");
            actions.append(cancel, confirm);
            dialog.append(body, actions);

            let result = false;
            cancel.addEventListener("click", () => dialog.close());
            confirm.addEventListener("click", () => {
                result = true;
                dialog.close();
            });
            dialog.addEventListener("close", () => {
                dialog.remove();
                resolve(result);
            });

            document.body.append(dialog);
            dialog.showModal();
            cancel.focus(); // tombol aman difokuskan lebih dulu
        });
    }

    static #button(label, className) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[14px] font-bold ${className}`;
        button.textContent = label;
        return button;
    }
}
