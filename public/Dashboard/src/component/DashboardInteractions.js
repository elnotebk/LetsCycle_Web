import { ImpactStat } from "../models/ImpactStat.js";
import { HomeStatsService } from "../services/HomeStatsService.js";

/** Owns dashboard scroll reveals, impact counts, and gallery controls. */
export class DashboardInteractions {
    #stats = new HomeStatsService();

    /** Binds the dashboard's reveal, count-up, and carousel interactions. */
    init() {
        this.#initRevealAndCounters();
        this.#initGalleryControls();
    }

    #initRevealAndCounters() {
        const revealTargets = document.querySelectorAll("[data-reveal]");
        const impactSection = document.querySelector("[data-impact-section]");
        const counters = document.querySelectorAll("[data-impact-count]");
        const animateCounters = async () => {
            const impact = await this.#stats.impact().catch(() => null);
            if (!impact) return; // tidak terbaca: tanda "–" di HTML tetap tampil, bukan angka karangan
            const stats = {
                waste: new ImpactStat({ value: impact.waste, decimals: Number.isInteger(impact.waste) ? 0 : 1, suffix: " kg" }),
                value: new ImpactStat({ value: impact.value, prefix: "Rp" }),
                products: new ImpactStat({ value: impact.products }),
                dropPoints: new ImpactStat({ value: impact.dropPoints }),
            };
            counters.forEach((counter) => this.#animateImpactCount(counter, stats[counter.dataset.impactCount]));
        };

        if (revealTargets.length && "IntersectionObserver" in window) {
            document.body.classList.add("has-motion");
            const animatedSections = new WeakSet();
            const observer = new IntersectionObserver((entries, currentObserver) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;

                    entry.target.classList.add("is-visible");
                    if (entry.target === impactSection && !animatedSections.has(entry.target)) {
                        animatedSections.add(entry.target);
                        animateCounters();
                    }
                    currentObserver.unobserve(entry.target);
                });
            }, { threshold: 0.05, rootMargin: "0px 0px -40px 0px" });

            revealTargets.forEach((target) => observer.observe(target));
        } else {
            animateCounters();
        }
    }

    #animateImpactCount(element, stat) {
        if (!stat) return;

        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            element.textContent = stat.format();
            return;
        }

        const startTime = performance.now();
        const update = (now) => {
            const progress = Math.min((now - startTime) / 1200, 1);
            const easedProgress = 1 - (1 - progress) ** 3;
            element.textContent = stat.format(stat.value * easedProgress);
            if (progress < 1) {
                requestAnimationFrame(update);
            } else {
                element.textContent = stat.format();
            }
        };
        requestAnimationFrame(update);
    }

    #initGalleryControls() {
        const galleryTrack = document.querySelector("#gallery-track");
        if (!galleryTrack) return;

        document.querySelectorAll("[data-carousel-direction]").forEach((button) => {
            button.addEventListener("click", () => {
                const firstCard = galleryTrack.querySelector(".gallery-card");
                if (!firstCard) return;

                const direction = button.dataset.carouselDirection === "next" ? 1 : -1;
                const trackStyle = window.getComputedStyle(galleryTrack);
                const gap = Number.parseFloat(trackStyle.columnGap) || 0;
                galleryTrack.scrollBy({
                    left: direction * (firstCard.getBoundingClientRect().width + gap),
                    behavior: "smooth",
                });
            });
        });
    }
}

if (document.querySelector("[data-reveal], #gallery-track")) {
    new DashboardInteractions().init();
}
