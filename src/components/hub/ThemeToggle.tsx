import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "bronzeado-hub-tema";
const CHANGE_EVENT = "bronzeado-hub-tema-alterado";

// Executado no head antes de desenhar a página, para restaurar o tema sem clarão.
// Conteúdo constante: nunca interpolar dados do usuário neste script.
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('${STORAGE_KEY}');var d=t==='escuro';document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light'}catch(e){document.documentElement.style.colorScheme=document.documentElement.classList.contains('dark')?'dark':'light'}`;

function escuro() {
  return document.documentElement.classList.contains("dark");
}
function aplicarTema(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
function assinar(callback: () => void) {
  function sincronizar(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) aplicarTema(event.newValue === "escuro");
  }
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", sincronizar);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", sincronizar);
  };
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(assinar, escuro, () => false);
  const label = dark ? "Ativar modo claro" : "Ativar modo noturno";
  function alternar() {
    const proximo = !escuro();
    aplicarTema(proximo);
    try {
      localStorage.setItem(STORAGE_KEY, proximo ? "escuro" : "claro");
    } catch {
      // Navegadores que bloqueiam armazenamento ainda permitem alternar nesta sessão.
    }
  }
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={label}
      aria-pressed={dark}
      title={label}
      className="shrink-0 rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {dark ? (
        <Sun aria-hidden="true" className="h-5 w-5" />
      ) : (
        <Moon aria-hidden="true" className="h-5 w-5" />
      )}
    </button>
  );
}
