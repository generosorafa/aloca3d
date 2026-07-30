import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const templateRoot = new URL("../", import.meta.url);

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the Aloca3D shell and product metadata", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html[^>]*lang="pt-BR"/i);
  assert.match(html, /<title>Aloca3D — Cada real no lugar certo<\/title>/i);
  assert.match(html, /Carregando Aloca3D/);
  assert.match(html, /Aloca3D/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape/i);
  assert.doesNotMatch(html, /react-loading-skeleton/i);
});

test("ships the complete local MVP without starter artifacts", async () => {
  const [
    page,
    layout,
    app,
    css,
    packageJson,
    firebaseClient,
    rules,
    staticIndex,
  ] =
    await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/AlocaApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../lib/firebase.ts", import.meta.url), "utf8"),
    readFile(new URL("../firestore.rules", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/index.html", import.meta.url), "utf8"),
  ]);

  assert.match(page, /<AlocaApp \/>/);
  assert.match(layout, /lang="pt-BR"/);
  assert.match(packageJson, /"motion"/);
  assert.match(packageJson, /"lucide-react"/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);

  for (const category of [
    "Reposição de filamento",
    "Energia",
    "Manutenção e renovação",
    "Reserva técnica",
    "Embalagens e insumos",
    "Impostos e taxas",
    "Remuneração do titular",
    "Caixa livre",
  ]) {
    assert.match(app, new RegExp(category));
  }

  assert.match(app, /Continuar com Google/);
  assert.match(app, /A recompor/);
  assert.match(app, /Motivo da correção/);
  assert.match(app, /Exportar backup/);
  assert.match(app, /AccessPending/);
  assert.match(packageJson, /"firebase"/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(
    css,
    /@media \(max-width: 700px\)[\s\S]*?\.currency-control input,[\s\S]*?\.search-field input \{[\s\S]*?font-size: 17px;/,
  );
  assert.doesNotMatch(layout, /maximumScale|userScalable/);
  assert.match(app, /function useIosInputZoomGuard\(\)/);
  assert.match(app, /maximum-scale=1/);
  assert.match(firebaseClient, /getRedirectResult\(auth\)/);
  assert.match(firebaseClient, /browserLocalPersistence/);
  assert.match(
    rules,
    /request\.auth\.uid == "RZ9JtC0ANDMDr8sIyTl2MCTrQwl1"/,
  );
  assert.doesNotMatch(rules, /REPLACE_WITH_OWNER_UID/);
  assert.match(rules, /allocationTotal\(data\) < 0/);
  assert.match(staticIndex, /<title>Aloca3D — Cada real no lugar certo<\/title>/i);

  await assert.rejects(
    access(new URL("../app/_sites-preview/SkeletonPreview.tsx", import.meta.url)),
  );
  await assert.rejects(
    access(new URL("public/_sites-preview", templateRoot)),
  );
});
