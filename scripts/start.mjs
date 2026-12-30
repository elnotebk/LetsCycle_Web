/**
 * Menjalankan LetCycle lewat `npm start` (Windows, macOS, dan Linux).
 * Port diambil dari variabel PORT (bawaan 3000); server menerima koneksi dari semua alamat (0.0.0.0).
 */
import { spawn } from "node:child_process";

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`PORT tidak valid: "${process.env.PORT}". Isi angka 1 sampai 65535.`);
    process.exit(1);
}

console.log(`LetCycle berjalan di port ${port}. Di komputer ini, buka http://127.0.0.1:${port}`);

// Di Windows lewat shell, supaya php.exe maupun php.bat (mis. Herd) sama-sama ditemukan.
const windows = process.platform === "win32";
const args = ["artisan", "serve", "--host=0.0.0.0", `--port=${port}`];
const server = windows
    ? spawn(`php ${args.join(" ")}`, { stdio: "inherit", shell: true })
    : spawn("php", args, { stdio: "inherit" });

server.on("error", (error) => {
    console.error(`PHP tidak bisa dijalankan: ${error.message}`);
    process.exit(1);
});
server.on("exit", (code) => process.exit(code ?? 0));

// Teruskan perintah berhenti, supaya server PHP tidak tertinggal.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => server.kill(signal));
}
