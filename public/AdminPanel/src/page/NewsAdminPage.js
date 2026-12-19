import { NewsService } from "../../../Dashboard/src/services/ContentService.js";
import { ImageValidator } from "../../../Dashboard/src/validators/ImageValidator.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, linkButton } from "../../../shared/utils/dom.js";
import { formatDate, slugify } from "../../../shared/utils/format.js";
import { actionGroup, dataTable, twoLine } from "./AdminShared.js";

const STATUS = { published: { label: "Terbit", tone: "green" }, draft: { label: "Draft", tone: "gray" } };

/** Berita Lingkungan: CRUD + unggah sampul ke bucket news-images (hanya admin menurut policy Storage). */
class NewsAdminPage {
    #kit = new PageKit();
    #news = new NewsService();
    #list = el("div");

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "news" }))) return;
        const add = button("Tulis Berita", "primary", { icon: "plus" });
        add.addEventListener("click", () => this.#edit());
        this.#kit.actions.append(add);
        this.#kit.body.append(this.#list);
        await this.#load();
    }

    async #load() {
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const rows = await this.#news.list({ includeDrafts: true, limit: 100 });
            this.#list.replaceChildren(dataTable(["Judul", "Status", "Terbit", "Aksi"], rows.map((item) => {
                const title = el("div", "flex items-center gap-3");
                if (item.coverUrl) title.append(el("img", "h-12 w-16 shrink-0 rounded-[8px] object-cover", "", { src: item.coverUrl, alt: "" }));
                title.append(twoLine(item.title, item.excerpt));
                const edit = button("Edit", "secondary", { size: "sm", icon: "pen" });
                edit.addEventListener("click", () => this.#edit(item));
                const remove = button("Hapus", "danger", { size: "sm", icon: "trash" });
                remove.addEventListener("click", () => this.#remove(item));
                return [
                    title, StatusChip.create(item.status, STATUS), item.published_at ? formatDate(item.published_at) : "-",
                    actionGroup(item.status === "published" ? linkButton("Lihat", new URL(`../../../News/detail.html?slug=${item.slug}`, import.meta.url).href, "secondary", { size: "sm" }) : null, edit, remove),
                ];
            }), { minWidth: "min-w-[680px]" }));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    async #edit(item = null) {
        const saved = await FormDialog.open({
            title: item ? "Edit berita" : "Tulis berita",
            fields: [
                { name: "title", label: "Judul", value: item?.title ?? "", required: true, maxlength: 150 },
                { name: "slug", label: "Slug URL", value: item?.slug ?? "", maxlength: 160, hint: "Kosongkan agar dibuat otomatis dari judul." },
                { name: "excerpt", label: "Ringkasan", type: "textarea", value: item?.excerpt ?? "", maxlength: 300 },
                { name: "content", label: "Isi berita", type: "textarea", value: item?.content ?? "", required: true },
                { name: "cover", label: item?.cover_path ? "Ganti sampul (opsional)" : "Gambar sampul (opsional)", type: "file", hint: "JPG, PNG, atau WEBP. Maksimal 2 MB." },
                { name: "status", label: "Status", type: "select", value: item?.status ?? "draft", options: [{ value: "draft", label: "Draft" }, { value: "published", label: "Terbitkan" }] },
            ],
            onSubmit: async (values, files) => {
                const slug = slugify(values.slug || values.title);
                const errors = {};
                if (values.title.length < 5) errors.title = "Judul minimal 5 karakter.";
                if (slug.length < 3) errors.slug = "Slug minimal 3 karakter (huruf kecil, angka, tanda minus).";
                if (values.content.length < 20) errors.content = "Isi berita minimal 20 karakter.";
                if (files.cover) {
                    const imageError = ImageValidator.validate(files.cover);
                    if (imageError) errors.cover = imageError;
                }
                if (Object.keys(errors).length) throw fieldErrors(errors);
                return this.#news.save({ ...values, slug }, files.cover, item);
            },
        });
        if (saved) {
            toast.show("Berita tersimpan.");
            await this.#load();
        }
    }

    async #remove(item) {
        if (!(await ConfirmDialog.open({ title: "Hapus berita?", message: `"${item.title}" dan gambar sampulnya akan dihapus.` }))) return;
        try {
            await this.#news.remove(item);
            toast.show("Berita dihapus.");
            await this.#load();
        } catch (error) {
            await this.#kit.fail(error);
        }
    }
}

new NewsAdminPage().init();
