-- Function to check if email exists in auth.users (including unconfirmed)
-- NOTE: This function is kept for potential manual validation needs
-- but is NOT used in registration flow anymore since email can be
-- same across different auth systems (admin vs customer)
CREATE OR REPLACE FUNCTION public.check_email_exists_in_auth(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  email_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO email_count
  FROM auth.users
  WHERE LOWER(email) = LOWER(p_email);

  RETURN email_count > 0;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.check_email_exists_in_auth(TEXT) TO authenticated;