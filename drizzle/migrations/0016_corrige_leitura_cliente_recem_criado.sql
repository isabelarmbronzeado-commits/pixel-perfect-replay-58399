ALTER POLICY privado_cliente_select ON public.clientes
USING (
  public.is_active_member(auth.uid())
  AND (proprietario_id = auth.uid() OR public.hub_pode_cliente(id))
);
COMMENT ON POLICY privado_cliente_select ON public.clientes IS 'Checks row ownership directly so INSERT RETURNING can read a newly created client; shared access remains checked by hub_pode_cliente.';