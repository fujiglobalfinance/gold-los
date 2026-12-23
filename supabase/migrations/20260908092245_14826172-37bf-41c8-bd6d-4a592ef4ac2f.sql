-- 1. password_reset_otps: RLS is on with no policies by design. Make that explicit.
CREATE POLICY "No direct client access to reset codes"
  ON public.password_reset_otps
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

-- 2. Internal SECURITY DEFINER helpers should not be directly callable by clients.
REVOKE EXECUTE ON FUNCTION public.can_edit_loan(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.can_view_loan(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_super_user() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_valid_username(text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.next_loan_id() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.next_packet_number() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.current_gold_rate() FROM anon;

-- 3. Keep what the application calls directly.
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_permissions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_gold_rates() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_gold_rate() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_loan(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.can_view_loan(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.next_loan_id() TO service_role;
GRANT EXECUTE ON FUNCTION public.next_packet_number() TO service_role;