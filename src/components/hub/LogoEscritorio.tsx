export function LogoEscritorio({ className = "" }: { className?: string }) {
  return (
    <img
      src="/images/bronzeado-logo-transparente.png"
      width={1389}
      height={1132}
      alt="Logo Bronzeado Advocacia — desde 1998"
      decoding="async"
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
