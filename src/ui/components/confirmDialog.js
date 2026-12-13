// A modal yes/no question built on <dialog>. Cancel is focused first so Enter never confirms by accident.
// Where <dialog>.showModal is missing (very old browsers, jsdom), it falls back to the open attribute.

import { el } from "../dom.js";

/**
 * @param {{title: string, message: string, confirmLabel: string, cancelLabel?: string, danger?: boolean,
 *          onConfirm: () => void, onCancel: () => void}} options
 * @returns {{element: HTMLDialogElement, open: () => void, close: () => void}}
 */
export function createConfirmDialog({ title, message, confirmLabel, cancelLabel = "Cancel", danger = true, onConfirm, onCancel }) {
    const titleNode = el("h2", { text: title, attrs: { id: `dialog-title-${Math.random().toString(36).slice(2, 8)}` } });
    const messageNode = el("p", { text: message });
    const cancel = el("button", { text: cancelLabel, attrs: { type: "button" } });
    const confirm = el("button", { class: danger ? "danger" : "", text: confirmLabel, attrs: { type: "button" } });
    const dialog = el("dialog", { class: "confirm-dialog", attrs: { "aria-labelledby": titleNode.id } },
        titleNode, messageNode, el("div", { class: "dialog-actions" }, cancel, confirm));

    const close = () => {
        if (typeof dialog.close === "function") { if (dialog.open) dialog.close(); } else dialog.removeAttribute("open");
    };

    const open = () => {
        if (dialog.open) return;
        if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
        cancel.focus();
    };

    cancel.addEventListener("click", () => { close(); onCancel?.(); });
    confirm.addEventListener("click", () => { close(); onConfirm?.(); });
    // Escape closes a modal dialog; treat it as Cancel.
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); onCancel?.(); });

    return {
        element: dialog,
        open,
        close,
        setText({ title: newTitle, message: newMessage }) {
            if (newTitle !== undefined) titleNode.textContent = newTitle;
            if (newMessage !== undefined) messageNode.textContent = newMessage;
        }
    };
}
