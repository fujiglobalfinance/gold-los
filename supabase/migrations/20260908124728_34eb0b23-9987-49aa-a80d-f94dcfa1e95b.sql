GRANT EXECUTE ON FUNCTION public.can_view_loan(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_loan(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_permissions() TO authenticated;