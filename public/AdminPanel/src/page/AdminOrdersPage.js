import { orderChipMap } from "../../../Dashboard/src/models/Order.js";
import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { FormDialog } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el } from "../../../shared/utils/dom.js";
import { formatDateTime, rupiah } from "../../../shared/utils/format.js";
import { actionGroup, chipWithNote, dataTable, searchBox, twoLine } from "./AdminShared.js";

const CHIPS = orderChipMap("seller");
const TABS = {
    returns: ["return_requested"], all: null, unpaid: ["unpaid"], process: ["paid", "packed"],
    shipped: ["shipped"], completed: ["completed"], closed: ["cancelled", "returned"],
};

/** Pesanan & Sengketa: semua pesanan; pengajuan pengembalian disetujui / ditolak (RPC admin_resolve_return). */
class AdminOrdersPage {
    #kit = new PageKit();
    #orders = new OrderService();
    #tab = "returns";
    #search = "";
    #list = el("div");

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "orders" }))) return;
        this.#kit.body.append(PageKit.tabs([
            { key: "returns", label: "Sengketa" }, { key: "all", label: "Semua" }, { key: "unpaid", label: "Belum Bayar" },
            { key: "process", label: "Diproses" }, { key: "shipped", label: "Dikirim" }, { key: "completed", label: "Selesai" },
            { key: "closed", label: "Batal / Retur" },
        ], this.#tab, (key) => {
            this.#tab = key;
            this.#load();
        }, "Status pesanan"), searchBox("Cari nomor pesanan", (value) => {
            this.#search = value;
            this.#load();
        }), this.#list);
        await this.#load();
    }

    async #load() {
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const orders = await this.#orders.listAll({ statuses: TABS[this.#tab], search: this.#search });
            this.#list.replaceChildren(dataTable(["Pesanan", "Pembeli → Toko", "Total", "Status", "Dibuat", "Aksi"], orders.map((order) => [
                twoLine(order.code, order.itemSummary),
                twoLine(order.buyerName, order.shopName),
                rupiah(order.total),
                chipWithNote(StatusChip.create(order.status, CHIPS), order.status === "return_requested" ? `Alasan: ${order.returnReason ?? "-"}` : ""),
                formatDateTime(order.createdAt),
                order.status === "return_requested" ? actionGroup(this.#resolve(order, true), this.#resolve(order, false)) : "",
            ])));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #resolve(order, approve) {
        const control = button(approve ? "Setujui" : "Tolak", approve ? "primary" : "danger", { size: "sm" });
        control.addEventListener("click", async () => {
            const done = await FormDialog.open({
                title: `${approve ? "Setujui" : "Tolak"} pengembalian ${order.code}?`,
                description: `Alasan pembeli: ${order.returnReason ?? "-"}`,
                fields: [{ name: "note", label: "Catatan admin", type: "textarea", maxlength: 300 }],
                submitLabel: approve ? "Setujui" : "Tolak",
                danger: !approve,
                onSubmit: (values) => this.#orders.resolveReturn(order.id, approve, values.note),
            });
            if (done) {
                toast.show(approve ? "Pengembalian disetujui." : "Pengembalian ditolak; pesanan kembali Selesai.");
                await Promise.all([this.#load(), this.#kit.refreshAdminCounts()]);
            }
        });
        return control;
    }
}

new AdminOrdersPage().init();
