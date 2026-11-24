"""Run after `lovable auth-session --json --self`; uses only temporary fictitious rows."""
import asyncio
from pathlib import Path
from uuid import uuid4

from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context


async def main():
    suffix = uuid4().hex[:10]
    client = f"Cliente FICTÍCIO regressão {suffix}"
    process = f"Processo FICTÍCIO regressão {suffix}"
    screenshots = Path("/tmp/browser/cadastros")
    screenshots.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser, viewport={"width": 507, "height": 575})
        page = await context.new_page()
        await page.goto("http://localhost:8080/clientes")
        try:
            await page.get_by_role("button", name="Novo cliente").click()
            await page.get_by_label("Nome *", exact=True).fill(client)
            await page.get_by_role("button", name="Salvar", exact=True).click()
            await expect(page.get_by_role("dialog")).to_have_count(0)
            await page.get_by_role("button", name=f"Editar {client}", exact=True).click()
            await page.get_by_label("Nome *", exact=True).fill(client + " editado")
            await page.get_by_label("Telefone", exact=True).fill("11999990000")
            await page.get_by_role("button", name="Salvar", exact=True).click()
            await expect(page.get_by_role("dialog")).to_have_count(0)
            await page.reload()
            await expect(page.get_by_role("button", name=f"Editar {client} editado", exact=True)).to_be_visible()
            await page.screenshot(path=str(screenshots / "cliente-salvo.png"))
            print("PASS: cliente criado sem CPF, editado e persistido após recarregar")

            await page.goto("http://localhost:8080/processos")
            await page.get_by_role("button", name="Novo processo", exact=True).click()
            await page.get_by_label("Título / identificação interna *", exact=True).fill(process)
            await page.get_by_label(client + " editado", exact=True).check()
            await page.get_by_role("button", name="Salvar processo", exact=True).click()
            await expect(page.get_by_role("heading", name="Novo processo", exact=True)).to_have_count(0)
            await page.goto("http://localhost:8080/processos")
            await page.get_by_role("button", name=f"Editar {process}", exact=True).click()
            await page.get_by_label("Título / identificação interna *", exact=True).fill(process + " editado")
            await page.get_by_role("button", name="Salvar processo", exact=True).click()
            await expect(page.get_by_role("heading", name="Editar processo", exact=True)).to_have_count(0)
            await page.goto("http://localhost:8080/processos")
            await expect(page.get_by_role("button", name=f"Editar {process} editado", exact=True)).to_be_visible()
            row = page.get_by_role("row").filter(has=page.get_by_role("button", name=f"Editar {process} editado", exact=True))
            await expect(row).to_contain_text(client + " editado")
            await page.screenshot(path=str(screenshots / "processo-salvo.png"))
            print("PASS: processo criado, editado e lido com o cliente vinculado")
        finally:
            # Delete only this run's unique fictitious rows, even after a failed assertion.
            result = await page.evaluate("""async ({client, process}) => {
                const {supabase:s} = await import('/src/integrations/supabase/client.ts');
                const ps = await s.from('processos').delete().in('titulo',[process, process+' editado']).select('id');
                const cs = await s.from('clientes').delete().in('nome',[client, client+' editado']).select('id');
                if (ps.error || cs.error) throw new Error('Falha na limpeza dos testes');
                const remaining = await s.from('clientes').select('id').in('nome',[client, client+' editado']);
                const processes = await s.from('processos').select('id').in('titulo',[process, process+' editado']);
                if (remaining.error || processes.error) throw new Error('Falha ao confirmar limpeza');
                return {clients:remaining.data.length, processes:processes.data.length};
            }""", {"client": client, "process": process})
            assert result == {"clients": 0, "processes": 0}, result
            print("PASS: nenhum cadastro fictício permaneceu")
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())