import { CatalogService } from "../../../Dashboard/src/services/ContentService.js";

const PRICE = new Intl.NumberFormat("id-ID");

/** Menampilkan kategori & harga sampah per kg (Setor Sampah) di bawah peta lokasi. */
export class WastePrices {
    async init() {
        const section = document.querySelector("[data-waste-section]");
        const grid = document.querySelector("[data-waste-prices]");
        if (!section || !grid) return;
        let rows = [];
        try {
            rows = await new CatalogService().wasteCategories();
        } catch {
            return; // gagal dimuat: bagian tetap tersembunyi, peta tetap jalan
        }
        if (!rows.length) return;
        grid.replaceChildren(...rows.map((row) => {
            const card = document.createElement("article");
            card.className = "grid gap-1 rounded-[14px] border border-line bg-white p-[18px] shadow-[0_5px_16px_rgba(38,50,56,0.045)]";
            const name = document.createElement("h3");
            name.className = "text-[15px] font-bold text-ink";
            name.textContent = row.name;
            const description = document.createElement("p");
            description.className = "text-[12px] leading-[1.5] text-muted";
            description.textContent = row.description;
            const price = document.createElement("p");
            price.className = "mt-1 text-[18px] font-extrabold text-teal";
            price.textContent = `Rp ${PRICE.format(row.price_per_kg)}`;
            const unit = document.createElement("span");
            unit.className = "text-[12px] font-medium text-muted";
            unit.textContent = " /kg";
            price.append(unit);
            card.append(name, description, price);
            return card;
        }));
        section.hidden = false;
    }
}

new WastePrices().init();
