--
-- PostgreSQL database dump
--

\restrict a5bHvN9V7bqM9DVoJsvmvTidv6DnrzLM2WprHu6BfJuAyAgPsNMcK5CrY1ZystR

-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: account_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.account_status AS ENUM (
    'pending',
    'active',
    'suspended',
    'rejected'
);


--
-- Name: app_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.app_role AS ENUM (
    'super_admin',
    'admin_branch',
    'employee',
    'web_admin'
);


--
-- Name: catalog_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.catalog_status AS ENUM (
    'draft',
    'published',
    'unpublished'
);


--
-- Name: condition_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.condition_status AS ENUM (
    'no_minus',
    'minus'
);


--
-- Name: minus_severity; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.minus_severity AS ENUM (
    'minor',
    'mayor'
);


--
-- Name: price_strategy; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.price_strategy AS ENUM (
    'min_price',
    'avg_price',
    'fixed'
);


--
-- Name: product_category; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.product_category AS ENUM (
    'iphone',
    'ipad',
    'accessory',
    'macbook',
    'watch',
    'airpods'
);


--
-- Name: session_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.session_status AS ENUM (
    'draft',
    'completed',
    'approved',
    'locked'
);


--
-- Name: session_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.session_type AS ENUM (
    'opening',
    'closing',
    'adhoc'
);


--
-- Name: sold_channel; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sold_channel AS ENUM (
    'pos',
    'ecommerce_tokopedia',
    'ecommerce_shopee',
    'website',
    'offline_non_pos'
);


--
-- Name: warranty_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.warranty_type AS ENUM (
    'resmi_bc',
    'ibox',
    'digimap',
    'blibli'
);


--
-- Name: add_accessory_stock(uuid, integer, bigint, uuid, text, date, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_accessory_stock(p_master_product_id uuid, p_qty integer, p_unit_price bigint DEFAULT NULL::bigint, p_supplier_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text, p_transaction_date date DEFAULT CURRENT_DATE, p_created_by uuid DEFAULT NULL::uuid) RETURNS TABLE(qty_display bigint, qty_gudang bigint)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_display BIGINT := 0;
  v_gudang  BIGINT := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_master_product_id::text));

  SELECT COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'display'), 0),
         COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'gudang'),  0)
    INTO v_display, v_gudang
    FROM public.accessory_stock_ledger l
   WHERE l.master_product_id = p_master_product_id;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah stok harus lebih dari 0' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.accessory_stock_ledger (
    master_product_id, transaction_date, qty, movement_type,
    reference_id, supplier_id, notes, created_by, unit_price, stock_area
  ) VALUES (
    p_master_product_id, p_transaction_date, p_qty, 'purchase',
    NULL, p_supplier_id, p_notes, p_created_by, p_unit_price, 'gudang'
  );

  RETURN QUERY SELECT v_display, v_gudang + p_qty;
END;
$$;


--
-- Name: check_email_exists_in_auth(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.check_email_exists_in_auth(p_email text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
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


--
-- Name: deduct_accessory_stock(uuid, integer, text, uuid, bigint, text, date, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.deduct_accessory_stock(p_master_product_id uuid, p_qty integer, p_movement_type text, p_reference_id uuid DEFAULT NULL::uuid, p_unit_price bigint DEFAULT NULL::bigint, p_notes text DEFAULT NULL::text, p_transaction_date date DEFAULT CURRENT_DATE, p_created_by uuid DEFAULT NULL::uuid) RETURNS TABLE(qty_display bigint, qty_gudang bigint)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_display BIGINT := 0;
  v_gudang  BIGINT := 0;
  v_from_display INTEGER := 0;
  v_from_gudang  INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_master_product_id::text));

  SELECT COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'display'), 0),
         COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'gudang'),  0)
    INTO v_display, v_gudang
    FROM public.accessory_stock_ledger l
   WHERE l.master_product_id = p_master_product_id;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah harus lebih dari 0' USING ERRCODE = 'check_violation';
  END IF;

  IF (v_display + v_gudang) < p_qty THEN
    RAISE EXCEPTION 'Stok aksesoris tidak cukup: display %, gudang %, diminta %',
      v_display, v_gudang, p_qty USING ERRCODE = 'check_violation';
  END IF;

  -- Display dulu; sisa diambil dari gudang.
  v_from_display := LEAST(GREATEST(v_display, 0)::INTEGER, p_qty);
  v_from_gudang  := p_qty - v_from_display;

  IF v_from_display > 0 THEN
    INSERT INTO public.accessory_stock_ledger (
      master_product_id, transaction_date, qty, movement_type,
      reference_id, unit_price, notes, created_by, stock_area
    ) VALUES (
      p_master_product_id, p_transaction_date, -v_from_display, p_movement_type,
      p_reference_id, p_unit_price, p_notes, p_created_by, 'display'
    );
  END IF;

  IF v_from_gudang > 0 THEN
    INSERT INTO public.accessory_stock_ledger (
      master_product_id, transaction_date, qty, movement_type,
      reference_id, unit_price, notes, created_by, stock_area
    ) VALUES (
      p_master_product_id, p_transaction_date, -v_from_gudang, p_movement_type,
      p_reference_id, p_unit_price, p_notes, p_created_by, 'gudang'
    );
  END IF;

  RETURN QUERY SELECT v_display - v_from_display, v_gudang - v_from_gudang;
END;
$$;


--
-- Name: fix_iphone_typos(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fix_iphone_typos() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  -- Step 1: Delete zero-stock Iphone typo entries (these are duplicates)
  -- These entries have no stock_units and would violate unique constraint if renamed
  DELETE FROM master_products
  WHERE id IN (
    '181b9769-7b5a-498e-8e63-b8d8883360ac',
    '2b7bff56-92b5-4818-a555-300b7c824e02',
    'da93ceaa-eb60-4223-9c84-58526e217403',
    '22589d58-f764-4aa2-b670-151af6201bbf',
    '68d43f1a-b10d-4a39-a16d-117f7a467c7c',
    'ba347ea5-8cb0-417f-b767-96db46351ad8',
    'a40ceb4c-4221-4291-9e81-fac53ac47a7f',
    '54e8e67c-533d-4f98-81ac-9f94080a6d3c',
    '1aa9ea36-9a6f-467a-91f1-857048c0f5ec',
    '8d696390-ca0b-45ec-8a51-154d2e479875',
    'b0949dc6-9bb4-4d82-91f2-0628b7071182',
    'f8e20689-ff22-4cc7-a043-473395ea3e8e',
    'fc58463c-0a22-4fcc-ac9d-ad5078a8d599',
    'f5c705d3-6078-4a10-aa14-a77059eb6f8f',
    '72a6b770-924d-4ea6-af63-fb32f7e729a7',
    '06e48840-f1c8-448b-b951-d52d6083c819',
    '7b75110a-86ec-4b33-99c8-6d45554ffc31',
    '6dbc46ea-d12a-4fa4-bb55-4ccef44c8ba8',
    'e0d7f81f-c3a5-445c-8634-9108184822cd',
    '5a389678-2723-47ec-bdf7-d8c749d6ef2c',
    '07166e7e-40ff-4872-a77e-fb82f27bf817',
    'd89e0dab-0393-4153-be05-58cdef2367db',
    '4988497e-dad7-4619-900c-96313f1fe3a2',
    '54ede2fd-2c0b-4595-be16-ac601baea856',
    'd65bcf6d-dfa1-4d8d-96c0-d5fb75eb548a',
    '2be180fb-c9f5-417e-b816-1b8d39369d95',
    '566a9221-2459-46ff-95b0-fe4875a53f12',
    '626587bf-a2de-4fe4-b2d6-353805e5d5d1',
    'db2b3720-634f-4eff-9352-a84232527bbc',
    '86490ff6-4300-4db0-b518-3c93c77b966b'
  );
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE 'Deleted % zero-stock Iphone typo entries', deleted_count;

  -- Step 2: Rename remaining Iphone → iPhone (these have no conflict)
  UPDATE master_products SET series = 'iPhone 11'
  WHERE series = 'Iphone 11';
  UPDATE master_products SET series = 'iPhone 12'
  WHERE series = 'Iphone 12';
  UPDATE master_products SET series = 'iPhone 12 Mini'
  WHERE series = 'Iphone 12 Mini';
  UPDATE master_products SET series = 'iPhone 12 Pro Max'
  WHERE series = 'Iphone 12 Pro Max';
  UPDATE master_products SET series = 'iPhone 13 Mini'
  WHERE series = 'Iphone 13 Mini';
  UPDATE master_products SET series = 'iPhone 13 Pro Max'
  WHERE series = 'Iphone 13 Pro Max';
  UPDATE master_products SET series = 'iPhone 14 Pro'
  WHERE series = 'Iphone 14 Pro';
  UPDATE master_products SET series = 'iPhone 15 Pro'
  WHERE series = 'Iphone 15 Pro';
  UPDATE master_products SET series = 'iPhone 15 Pro Max'
  WHERE series = 'Iphone 15 Pro Max';
  UPDATE master_products SET series = 'iPhone 16'
  WHERE series = 'Iphone 16';
  UPDATE master_products SET series = 'iPhone 16 Pro Max'
  WHERE series = 'Iphone 16 Pro Max';
  UPDATE master_products SET series = 'iPhone 17 Pro'
  WHERE series = 'Iphone 17 Pro';
  UPDATE master_products SET series = 'iPhone Xr'
  WHERE series = 'Iphone Xr';

  -- Step 3: Fix color case (purple lowercase → Purple)
  UPDATE master_products SET color = 'Purple'
  WHERE series = 'iPhone 11' AND color = 'purple';
  UPDATE master_products SET color = 'White'
  WHERE series = 'iPhone 13' AND color = 'white';
  UPDATE master_products SET color = 'Purple'
  WHERE series = 'iPhone 14 Pro' AND color = 'purple';
  UPDATE master_products SET color = 'White'
  WHERE series = 'iPhone 13' AND color = 'white';

  -- Step 4: Fix iPhone 12 mini & 13 mini catalog_products product_id = NULL
  UPDATE catalog_products cp SET product_id = (
    SELECT id FROM master_products mp
    WHERE mp.series = 'iPhone 12 Mini'
    AND mp.storage_gb = 128 AND mp.warranty_type = 'resmi_bc'
    LIMIT 1
  )
  WHERE cp.catalog_series ILIKE '%iPhone 12 mini%';

  UPDATE catalog_products cp SET product_id = (
    SELECT id FROM master_products mp
    WHERE mp.series = 'iPhone 13 Mini'
    AND mp.storage_gb = 128 AND mp.warranty_type = 'resmi_bc'
    LIMIT 1
  )
  WHERE cp.catalog_series ILIKE '%iPhone 13 mini%';

  RAISE NOTICE 'Done fixing Iphone typos and mini product_id';
END;
$$;


--
-- Name: get_active_flash_sale_info(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_active_flash_sale_info() RETURNS SETOF json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT row_to_json(t) FROM (
    SELECT is_active, start_time, end_time, duration_hours, event_name
    FROM public.flash_sale_settings
    WHERE is_active = true
    LIMIT 1
  ) t
$$;


--
-- Name: get_user_role(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_user_role(_user_id uuid) RETURNS public.app_role
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT role FROM public.user_roles WHERE user_id = _user_id LIMIT 1
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'pending'
  );
  RETURN NEW;
END;
$$;


--
-- Name: has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;


--
-- Name: move_accessory_to_display(uuid, integer, text, date, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.move_accessory_to_display(p_master_product_id uuid, p_qty integer, p_notes text DEFAULT NULL::text, p_transaction_date date DEFAULT CURRENT_DATE, p_created_by uuid DEFAULT NULL::uuid) RETURNS TABLE(qty_display bigint, qty_gudang bigint)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_display BIGINT := 0;
  v_gudang  BIGINT := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_master_product_id::text));

  SELECT COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'display'), 0),
         COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'gudang'),  0)
    INTO v_display, v_gudang
    FROM public.accessory_stock_ledger l
   WHERE l.master_product_id = p_master_product_id;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah yang ditarik harus lebih dari 0' USING ERRCODE = 'check_violation';
  END IF;

  IF v_gudang < p_qty THEN
    RAISE EXCEPTION 'Stok gudang tidak cukup: gudang %, diminta %', v_gudang, p_qty
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.accessory_stock_ledger (
    master_product_id, transaction_date, qty, movement_type,
    reference_id, notes, created_by, stock_area
  ) VALUES (
    p_master_product_id, p_transaction_date, p_qty, 'display_restock',
    NULL, p_notes, p_created_by, 'display'
  );

  INSERT INTO public.accessory_stock_ledger (
    master_product_id, transaction_date, qty, movement_type,
    reference_id, notes, created_by, stock_area
  ) VALUES (
    p_master_product_id, p_transaction_date, -p_qty, 'display_restock',
    NULL, p_notes, p_created_by, 'gudang'
  );

  RETURN QUERY SELECT v_display + p_qty, v_gudang - p_qty;
END;
$$;


--
-- Name: release_stock_on_cancel(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.release_stock_on_cancel() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF NEW.status IN ('cancelled', 'failed')
     AND OLD.status NOT IN ('cancelled', 'failed')
  THEN
    UPDATE public.stock_units
    SET stock_status      = 'available',
        sold_reference_id = NULL
    WHERE sold_reference_id = NEW.id::text
      AND stock_status      = 'reserved';
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: restore_accessory_stock(uuid, date, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.restore_accessory_stock(p_reference_id uuid, p_transaction_date date DEFAULT CURRENT_DATE, p_created_by uuid DEFAULT NULL::uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  r        RECORD;
  v_count  INTEGER := 0;
BEGIN
  IF EXISTS (
    SELECT 1
      FROM public.accessory_stock_ledger l
     WHERE l.reference_id = p_reference_id
       AND l.movement_type = 'adjustment'
       AND l.notes = 'Stok dikembalikan karena transaksi dibatalkan'
  ) THEN
    RETURN 0;
  END IF;

  FOR r IN
    SELECT l.master_product_id, l.qty, l.stock_area, l.unit_price
      FROM public.accessory_stock_ledger l
     WHERE l.reference_id = p_reference_id
       AND l.qty < 0
       AND l.movement_type IN ('direct_sale', 'bonus_sale')
  LOOP
    PERFORM pg_advisory_xact_lock(hashtext(r.master_product_id::text));

    INSERT INTO public.accessory_stock_ledger (
      master_product_id, transaction_date, qty, movement_type,
      reference_id, unit_price, notes, created_by, stock_area
    ) VALUES (
      r.master_product_id, p_transaction_date, -r.qty, 'adjustment',
      p_reference_id, r.unit_price,
      'Stok dikembalikan karena transaksi dibatalkan', p_created_by, r.stock_area
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: accessory_stock_ledger; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.accessory_stock_ledger (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    master_product_id uuid NOT NULL,
    transaction_date date DEFAULT CURRENT_DATE NOT NULL,
    qty integer NOT NULL,
    movement_type text NOT NULL,
    reference_id uuid,
    supplier_id uuid,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    unit_price bigint,
    stock_area text DEFAULT 'gudang'::text NOT NULL,
    CONSTRAINT accessory_stock_ledger_stock_area_check CHECK ((stock_area = ANY (ARRAY['display'::text, 'gudang'::text])))
);


--
-- Name: master_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.master_products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    category public.product_category NOT NULL,
    series text NOT NULL,
    storage_gb integer,
    color text,
    size_mm integer,
    warranty_type public.warranty_type,
    base_price bigint,
    weight_gram integer,
    is_active boolean DEFAULT true NOT NULL,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: accessory_stock_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.accessory_stock_summary AS
 SELECT mp.id AS master_product_id,
    mp.series AS name,
    mp.category,
    COALESCE(sum(asl.qty), (0)::bigint) AS qty_remaining,
    COALESCE(sum(asl.qty) FILTER (WHERE (asl.stock_area = 'display'::text)), (0)::bigint) AS qty_display,
    COALESCE(sum(asl.qty) FILTER (WHERE (asl.stock_area = 'gudang'::text)), (0)::bigint) AS qty_gudang
   FROM (public.master_products mp
     LEFT JOIN public.accessory_stock_ledger asl ON ((asl.master_product_id = mp.id)))
  WHERE ((mp.category = 'accessory'::public.product_category) AND (mp.is_active = true))
  GROUP BY mp.id, mp.series, mp.category;


--
-- Name: activity_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    user_email text,
    action text NOT NULL,
    entity_type text,
    entity_id text,
    details jsonb,
    ip_address text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: avatars; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.avatars (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    url text NOT NULL,
    label text,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: bonus_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bonus_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    icon text,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    track_stock boolean DEFAULT false NOT NULL,
    master_product_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: bonus_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bonus_rules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    bonus_item_id uuid NOT NULL,
    scope_type text NOT NULL,
    category text,
    master_product_id uuid,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: branches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.branches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    code text,
    city text,
    district text,
    province text,
    village text,
    full_address text,
    phone text,
    postal_code text,
    google_maps_url text,
    latitude double precision,
    longitude double precision,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: catalog_distribution_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.catalog_distribution_photos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    catalog_product_id uuid,
    distribution character varying(50) NOT NULL,
    color character varying(100),
    photo_type character varying(20) DEFAULT 'color'::character varying NOT NULL,
    photo_url text NOT NULL,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT chk_color_has_color CHECK ((((photo_type)::text <> 'color'::text) OR (color IS NOT NULL))),
    CONSTRAINT chk_cover_no_color CHECK ((((photo_type)::text <> 'cover'::text) OR (((photo_type)::text = 'cover'::text) AND (color IS NULL)))),
    CONSTRAINT chk_photo_type CHECK (((photo_type)::text = ANY ((ARRAY['cover'::character varying, 'color'::character varying])::text[])))
);


--
-- Name: catalog_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.catalog_products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid,
    display_name text NOT NULL,
    slug text,
    thumbnail_url text,
    override_display_price bigint,
    highlight_product boolean DEFAULT false NOT NULL,
    promo_badge text,
    promo_label text,
    rating_score numeric(3,2) DEFAULT 0,
    free_shipping boolean DEFAULT false NOT NULL,
    spec_warranty_duration text,
    catalog_status text DEFAULT 'draft'::text NOT NULL,
    publish_to_web boolean DEFAULT false NOT NULL,
    is_flash_sale boolean DEFAULT false NOT NULL,
    catalog_series text,
    catalog_warranty_type text,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    warranty_category text,
    short_description text,
    full_description text,
    gallery_urls jsonb DEFAULT '[]'::jsonb,
    publish_to_pos boolean DEFAULT false NOT NULL,
    publish_to_marketplace boolean DEFAULT false NOT NULL,
    price_strategy text DEFAULT 'min_price'::text NOT NULL,
    show_condition_breakdown boolean DEFAULT false NOT NULL,
    tokopedia_url text,
    shopee_url text,
    bonus_items jsonb DEFAULT '[]'::jsonb,
    shipping_discount_type text DEFAULT 'none'::text NOT NULL,
    shipping_discount_value numeric,
    discount_active boolean DEFAULT false NOT NULL,
    discount_type text,
    discount_value numeric,
    discount_start_at timestamp with time zone,
    discount_end_at timestamp with time zone,
    flash_sale_discount_type text,
    flash_sale_discount_value numeric,
    spec_condition text,
    spec_brand text,
    spec_screen_protector_type text,
    spec_case_type text,
    spec_custom_product text,
    spec_built_in_battery text,
    spec_condition_detail text,
    spec_cable_type text,
    spec_phone_model text,
    spec_postel_cert text,
    spec_shipped_from text,
    branch_id uuid,
    created_by uuid,
    updated_by uuid
);


--
-- Name: changelog_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.changelog_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    version text,
    title text NOT NULL,
    description text,
    type text DEFAULT 'improvement'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: customer_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_addresses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    label text,
    recipient_name text NOT NULL,
    phone text NOT NULL,
    province text,
    city text,
    district text,
    village text,
    postal_code text,
    full_address text NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: discount_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.discount_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    description text,
    discount_type text DEFAULT 'percentage'::text NOT NULL,
    discount_value bigint DEFAULT 0 NOT NULL,
    min_purchase bigint,
    max_discount bigint,
    usage_limit integer,
    usage_count integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    valid_from timestamp with time zone,
    valid_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    shipping_subsidy_unlimited boolean DEFAULT false NOT NULL,
    shipping_subsidy_amount numeric,
    max_discount_cap numeric,
    discount_percent integer,
    min_purchase_amount bigint,
    applies_to_all boolean DEFAULT true NOT NULL,
    discount_amount bigint,
    max_uses integer,
    used_count integer DEFAULT 0 NOT NULL,
    cover_packing_kayu boolean DEFAULT false NOT NULL
);


--
-- Name: flash_sale_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.flash_sale_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    start_time timestamp with time zone,
    end_time timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    duration_hours integer DEFAULT 24 NOT NULL,
    event_name text
);


--
-- Name: invoice_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invoice_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    branch_id uuid,
    logo_url text,
    company_name text,
    company_address text,
    company_phone text,
    footer_note text,
    show_logo boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    footer_text text,
    terms_json jsonb,
    number_prefix text DEFAULT 'INV'::text,
    number_format text DEFAULT 'branch_code'::text,
    custom_code text DEFAULT ''::text,
    sequence_reset text DEFAULT 'monthly'::text,
    sequence_start integer DEFAULT 1,
    use_date_reset boolean DEFAULT true,
    default_due_days integer DEFAULT 0,
    font_title_size integer DEFAULT 42,
    font_invoice_id_size integer DEFAULT 24,
    font_company_name_size integer DEFAULT 32,
    font_branch_info_size integer DEFAULT 11,
    font_transaction_code_size integer DEFAULT 20,
    font_address_size integer DEFAULT 11,
    font_served_by_size integer DEFAULT 11,
    font_terms_size integer DEFAULT 11,
    signature_url text,
    signature_type text DEFAULT 'system'::text,
    wa_template text,
    pdf_name_format text DEFAULT '{customer}_{date}'::text,
    additional_notes text[],
    logo_type text DEFAULT 'icon'::text,
    font_family text DEFAULT 'Poppins'::text,
    stamp_text text DEFAULT 'IVALORA GADGET'::text,
    stamp_sub_text text DEFAULT 'INDONESIA'::text,
    document_link_base text,
    header_tagline text,
    header_tagline_align text DEFAULT 'center'::text
);


--
-- Name: invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invoices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    invoice_number text NOT NULL,
    transaction_id uuid NOT NULL,
    branch_id uuid,
    status text DEFAULT 'draft'::text NOT NULL,
    customer_name text,
    total bigint DEFAULT 0 NOT NULL,
    payment_status text DEFAULT 'unpaid'::text NOT NULL,
    invoice_date date DEFAULT CURRENT_DATE NOT NULL,
    paid_at timestamp with time zone,
    channel text,
    handled_by_name text,
    public_token text DEFAULT encode(extensions.gen_random_bytes(16), 'hex'::text),
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    title text NOT NULL,
    message text,
    type text DEFAULT 'info'::text NOT NULL,
    is_read boolean DEFAULT false NOT NULL,
    link text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: opname_scanned_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opname_scanned_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_id uuid NOT NULL,
    stock_unit_id uuid,
    scanned_value text,
    scan_result text DEFAULT 'matched'::text NOT NULL,
    scanned_by uuid,
    scanned_at timestamp with time zone DEFAULT now() NOT NULL,
    imei text,
    action_taken text,
    action_notes text
);


--
-- Name: opname_schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opname_schedules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    branch_id uuid NOT NULL,
    scheduled_date date NOT NULL,
    status text DEFAULT 'scheduled'::text NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    cron_time text,
    days_of_week integer[] DEFAULT '{1,2,3,4,5,6}'::integer[],
    schedule_type text DEFAULT 'one_time'::text NOT NULL,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: opname_session_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opname_session_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_id uuid NOT NULL,
    user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: opname_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opname_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    branch_id uuid NOT NULL,
    session_code text,
    status text DEFAULT 'draft'::text NOT NULL,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    session_type text DEFAULT 'adhoc'::text NOT NULL,
    session_status text DEFAULT 'draft'::text NOT NULL,
    total_expected integer DEFAULT 0 NOT NULL,
    total_scanned integer DEFAULT 0 NOT NULL,
    total_match integer DEFAULT 0 NOT NULL,
    total_missing integer DEFAULT 0 NOT NULL,
    total_unregistered integer DEFAULT 0 NOT NULL,
    approved_by uuid,
    approved_at timestamp with time zone,
    locked_at timestamp with time zone
);


--
-- Name: opname_snapshot_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opname_snapshot_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_id uuid NOT NULL,
    stock_unit_id uuid,
    product_id uuid,
    imei text,
    serial_number text,
    stock_status text,
    branch_id uuid,
    snapshot_at timestamp with time zone DEFAULT now() NOT NULL,
    unit_id uuid,
    product_label text,
    selling_price bigint,
    cost_price bigint,
    scan_result text DEFAULT 'match'::text NOT NULL,
    action_taken text,
    action_notes text,
    sold_reference_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: payment_methods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payment_methods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    type text DEFAULT 'cash'::text NOT NULL,
    account_number text,
    account_name text,
    bank_name text,
    is_active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    branch_id uuid
);


--
-- Name: rajaongkir_api_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rajaongkir_api_keys (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    label text,
    api_key text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    priority integer DEFAULT 1 NOT NULL
);


--
-- Name: reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reviews (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_name text NOT NULL,
    rating integer DEFAULT 5 NOT NULL,
    comment text,
    product_name text,
    is_approved boolean DEFAULT false NOT NULL,
    is_featured boolean DEFAULT false NOT NULL,
    customer_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sale_campaign_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sale_campaign_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    catalog_product_id uuid,
    discount_percent integer,
    discount_amount bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sale_campaigns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sale_campaigns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_name text NOT NULL,
    gradient_start text,
    gradient_end text,
    start_time timestamp with time zone,
    end_time timestamp with time zone,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: service_sparepart_grades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_sparepart_grades (
    grade text NOT NULL,
    description text,
    sort_order integer DEFAULT 0 NOT NULL
);


--
-- Name: service_spareparts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_spareparts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    jenis text NOT NULL,
    series text NOT NULL,
    grade text NOT NULL,
    stock_total integer DEFAULT 0 NOT NULL,
    harga_jual bigint,
    tgl_update_stok date DEFAULT CURRENT_DATE NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT service_spareparts_stock_total_check CHECK ((stock_total >= 0))
);


--
-- Name: TABLE service_spareparts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.service_spareparts IS 'Sparepart & jasa perbaikan (LCD, baterai, kamera, backglass). Terpisah dari master_products.';


--
-- Name: COLUMN service_spareparts.jenis; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.service_spareparts.jenis IS 'Jenis barang/jasa: LCD, Baterai, Kamera Belakang, Backglass, Kamera Depan, Cuci Jamur Kamera.';


--
-- Name: COLUMN service_spareparts.grade; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.service_spareparts.grade IS 'Standard | Premium | 1:1 Original | Original (Used) | Original (Genuine)';


--
-- Name: service_vendors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_vendors (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    address text,
    phone text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: shipping_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipping_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    packing_kayu_global integer DEFAULT 50000 NOT NULL,
    packing_kayu_jawa integer,
    packing_kayu_sumatra integer,
    packing_kayu_kalimantan integer,
    packing_kayu_sulawesi integer,
    packing_kayu_ntt integer,
    packing_kayu_maluku integer,
    packing_kayu_papua integer,
    enabled_couriers text[] DEFAULT '{jne,pos,tiki,sicepat,jnt}'::text[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid
);


--
-- Name: stock_status_labels; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_status_labels (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key text NOT NULL,
    label text NOT NULL,
    color_hue integer DEFAULT 0 NOT NULL,
    color_saturation integer DEFAULT 0 NOT NULL,
    color_lightness integer DEFAULT 50 NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    is_system boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: stock_unit_bc_checks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_unit_bc_checks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    stock_unit_id uuid NOT NULL,
    imei text NOT NULL,
    status text NOT NULL,
    registered_at text,
    message text,
    evidence_url text,
    checked_by uuid,
    checked_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    source text DEFAULT 'api'::text NOT NULL,
    CONSTRAINT stock_unit_bc_checks_evidence_check CHECK (((status = 'registered'::text) OR (evidence_url IS NOT NULL))),
    CONSTRAINT stock_unit_bc_checks_source_check CHECK ((source = ANY (ARRAY['api'::text, 'manual'::text]))),
    CONSTRAINT stock_unit_bc_checks_status_check CHECK ((status = ANY (ARRAY['registered'::text, 'not_registered'::text, 'invalid'::text, 'error'::text])))
);


--
-- Name: TABLE stock_unit_bc_checks; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.stock_unit_bc_checks IS 'Hasil pengecekan registrasi IMEI ke database CEIR Bea Cukai per unit stok.';


--
-- Name: COLUMN stock_unit_bc_checks.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stock_unit_bc_checks.status IS 'registered | not_registered | invalid | error — hasil Tasya AI, atau registered bila dikonfirmasi manual.';


--
-- Name: COLUMN stock_unit_bc_checks.registered_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stock_unit_bc_checks.registered_at IS 'Tanggal registrasi CEIR seperti dilaporkan Tasya AI (teks apa adanya).';


--
-- Name: COLUMN stock_unit_bc_checks.evidence_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stock_unit_bc_checks.evidence_url IS 'Foto bukti pengecekan di website Bea Cukai. Wajib ada kalau status bukan registered.';


--
-- Name: COLUMN stock_unit_bc_checks.source; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stock_unit_bc_checks.source IS 'api = hasil Tasya AI; manual = dikonfirmasi admin/officer setelah cek di website Bea Cukai.';


--
-- Name: stock_unit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_unit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    unit_id uuid NOT NULL,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    field_changed text NOT NULL,
    old_value text,
    new_value text,
    reason text
);


--
-- Name: stock_unit_qc; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_unit_qc (
    stock_unit_id uuid NOT NULL,
    results jsonb DEFAULT '{}'::jsonb NOT NULL,
    battery_health smallint,
    notes text,
    finding_count integer DEFAULT 0 NOT NULL,
    checked_by uuid,
    checked_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT stock_unit_qc_battery_health_check CHECK (((battery_health IS NULL) OR ((battery_health >= 1) AND (battery_health <= 100)))),
    CONSTRAINT stock_unit_qc_finding_count_check CHECK ((finding_count >= 0))
);


--
-- Name: TABLE stock_unit_qc; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.stock_unit_qc IS 'Hasil pemeriksaan QC per unit stok. condition_status/minus_severity tetap di stock_units.';


--
-- Name: COLUMN stock_unit_qc.results; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stock_unit_qc.results IS 'Jawaban per butir QC: {"<butir_id>": [<indeks_opsi>]} — indeks 0 = Normal.';


--
-- Name: COLUMN stock_unit_qc.battery_health; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stock_unit_qc.battery_health IS 'Kesehatan baterai saat unit masuk (%). Wajib diisi saat QC, tidak menentukan kondisi unit.';


--
-- Name: stock_units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_units (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    imei text,
    serial_number text,
    qty_available integer,
    cost_price_per_unit bigint,
    condition_status public.condition_status DEFAULT 'no_minus'::public.condition_status,
    minus_severity public.minus_severity,
    minus_description text,
    selling_price bigint,
    cost_price bigint,
    stock_status text DEFAULT 'available'::text NOT NULL,
    sold_channel public.sold_channel,
    sold_reference_id text,
    reserved_at timestamp with time zone,
    sold_at timestamp with time zone,
    status_changed_at timestamp with time zone DEFAULT now() NOT NULL,
    received_at date DEFAULT CURRENT_DATE NOT NULL,
    estimated_arrival_at date,
    supplier text,
    supplier_id uuid,
    batch_code text,
    notes text,
    branch_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    battery_health smallint,
    qc_checked_at timestamp with time zone,
    CONSTRAINT stock_units_battery_health_check CHECK (((battery_health IS NULL) OR ((battery_health >= 1) AND (battery_health <= 100))))
);


--
-- Name: stock_unit_qc_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.stock_unit_qc_summary AS
 SELECT u.id,
    u.imei,
    u.serial_number,
    u.product_id,
    u.branch_id,
    u.stock_status,
    u.condition_status,
    u.minus_severity,
    u.minus_description,
    u.battery_health,
    u.qc_checked_at,
    q.finding_count,
    q.notes AS qc_notes,
    q.checked_by,
    q.checked_at
   FROM (public.stock_units u
     LEFT JOIN public.stock_unit_qc q ON ((q.stock_unit_id = u.id)));


--
-- Name: suppliers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.suppliers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    contact_name text,
    phone text,
    email text,
    address text,
    notes text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: trade_in_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trade_in_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_name text NOT NULL,
    customer_phone text NOT NULL,
    customer_email text,
    product_type text DEFAULT 'iPhone'::text NOT NULL,
    warranty_type text,
    model text NOT NULL,
    has_original_box boolean,
    imei1 text,
    imei2 text,
    icloud_status text,
    battery_health smallint,
    notes text,
    answers jsonb DEFAULT '{}'::jsonb NOT NULL,
    findings jsonb DEFAULT '[]'::jsonb NOT NULL,
    finding_count integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    purpose text,
    user_id uuid,
    CONSTRAINT trade_in_requests_battery_health_check CHECK (((battery_health IS NULL) OR ((battery_health >= 1) AND (battery_health <= 100)))),
    CONSTRAINT trade_in_requests_contact_check CHECK (((length(btrim(customer_name)) > 0) AND (length(btrim(customer_phone)) > 0))),
    CONSTRAINT trade_in_requests_finding_count_check CHECK ((finding_count >= 0)),
    CONSTRAINT trade_in_requests_purpose_check CHECK (((purpose IS NULL) OR (purpose = ANY (ARRAY['tukar_tambah'::text, 'jual_putus'::text])))),
    CONSTRAINT trade_in_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'in_review'::text, 'contacted'::text, 'approved'::text, 'rejected'::text, 'cancelled'::text])))
);


--
-- Name: TABLE trade_in_requests; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.trade_in_requests IS 'Permintaan Trade-In dari customer (halaman publik /tukar-tukar).';


--
-- Name: COLUMN trade_in_requests.answers; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trade_in_requests.answers IS 'Jawaban checklist Trade-In: {"<butir_id>": "<nilai>" | ["<nilai>", ...]}. Nilai "ok" = normal.';


--
-- Name: COLUMN trade_in_requests.findings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trade_in_requests.findings IS 'Ringkasan temuan kondisi (butir selain normal) hasil isian customer.';


--
-- Name: COLUMN trade_in_requests.purpose; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trade_in_requests.purpose IS 'Tujuan trade-in: tukar_tambah (tukar dengan unit di toko) atau jual_putus (jual tanpa tukar).';


--
-- Name: transaction_bonus_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.transaction_bonus_claims (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    transaction_id uuid NOT NULL,
    chosen_bonus_id uuid,
    review_proof_url text NOT NULL,
    submitted_at timestamp with time zone DEFAULT now() NOT NULL,
    submitted_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: transaction_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.transaction_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    transaction_id uuid NOT NULL,
    stock_unit_id uuid,
    product_name text NOT NULL,
    imei text,
    serial_number text,
    qty integer DEFAULT 1 NOT NULL,
    unit_price bigint DEFAULT 0 NOT NULL,
    subtotal bigint DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    product_label text,
    selling_price bigint,
    accessory_id uuid,
    CONSTRAINT chk_transaction_items_ref CHECK (((stock_unit_id IS NOT NULL) OR (accessory_id IS NOT NULL)))
);


--
-- Name: transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    transaction_code text,
    branch_id uuid,
    customer_name text,
    customer_phone text,
    customer_email text,
    customer_address text,
    total bigint DEFAULT 0 NOT NULL,
    discount bigint DEFAULT 0 NOT NULL,
    grand_total bigint DEFAULT 0 NOT NULL,
    payment_method text,
    payment_status text DEFAULT 'unpaid'::text NOT NULL,
    channel public.sold_channel,
    handled_by uuid,
    handled_by_name text,
    notes text,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    customer_user_id uuid,
    doku_payment_url text,
    doku_token_id text,
    doku_expired_date text,
    payment_method_name text,
    shipping_courier text,
    shipping_service text,
    admin_notes text,
    cancellation_reason text,
    split_channels jsonb,
    source_type text
);


--
-- Name: user_branches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_branches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    branch_id uuid NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    full_name text,
    phone text,
    avatar_url text,
    status public.account_status DEFAULT 'pending'::public.account_status NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    last_resend_at timestamp with time zone
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: warranty_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.warranty_claims (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    unit_id uuid NOT NULL,
    claim_date date DEFAULT CURRENT_DATE NOT NULL,
    issue_description text,
    repair_branch_id uuid,
    status text DEFAULT 'pending'::text NOT NULL,
    resolution text,
    resolved_at timestamp with time zone,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    repair_cost bigint,
    resolution_type text,
    imei text,
    product_label text,
    customer_name text,
    replacement_unit_id uuid,
    is_imei_warranty_claimed boolean DEFAULT false NOT NULL,
    service_vendor_name text,
    completed_at timestamp with time zone,
    claim_type text DEFAULT 'unit_warranty'::text NOT NULL,
    description text,
    service_vendor_id uuid,
    claimed_by uuid,
    claim_status text DEFAULT 'pending'::text NOT NULL
);


--
-- Name: warranty_labels; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.warranty_labels (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key text NOT NULL,
    label text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    description text,
    sort_order integer DEFAULT 0 NOT NULL
);


--
-- Name: accessory_stock_ledger accessory_stock_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accessory_stock_ledger
    ADD CONSTRAINT accessory_stock_ledger_pkey PRIMARY KEY (id);


--
-- Name: activity_logs activity_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_pkey PRIMARY KEY (id);


--
-- Name: avatars avatars_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avatars
    ADD CONSTRAINT avatars_pkey PRIMARY KEY (id);


--
-- Name: bonus_items bonus_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bonus_items
    ADD CONSTRAINT bonus_items_pkey PRIMARY KEY (id);


--
-- Name: bonus_rules bonus_rules_bonus_item_id_category_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bonus_rules
    ADD CONSTRAINT bonus_rules_bonus_item_id_category_key UNIQUE (bonus_item_id, category);


--
-- Name: bonus_rules bonus_rules_bonus_item_id_master_product_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bonus_rules
    ADD CONSTRAINT bonus_rules_bonus_item_id_master_product_id_key UNIQUE (bonus_item_id, master_product_id);


--
-- Name: bonus_rules bonus_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bonus_rules
    ADD CONSTRAINT bonus_rules_pkey PRIMARY KEY (id);


--
-- Name: branches branches_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.branches
    ADD CONSTRAINT branches_code_key UNIQUE (code);


--
-- Name: branches branches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.branches
    ADD CONSTRAINT branches_pkey PRIMARY KEY (id);


--
-- Name: catalog_distribution_photos catalog_distribution_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_distribution_photos
    ADD CONSTRAINT catalog_distribution_photos_pkey PRIMARY KEY (id);


--
-- Name: catalog_products catalog_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_products
    ADD CONSTRAINT catalog_products_pkey PRIMARY KEY (id);


--
-- Name: catalog_products catalog_products_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_products
    ADD CONSTRAINT catalog_products_slug_key UNIQUE (slug);


--
-- Name: changelog_entries changelog_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.changelog_entries
    ADD CONSTRAINT changelog_entries_pkey PRIMARY KEY (id);


--
-- Name: customer_addresses customer_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_pkey PRIMARY KEY (id);


--
-- Name: discount_codes discount_codes_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.discount_codes
    ADD CONSTRAINT discount_codes_code_key UNIQUE (code);


--
-- Name: discount_codes discount_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.discount_codes
    ADD CONSTRAINT discount_codes_pkey PRIMARY KEY (id);


--
-- Name: flash_sale_settings flash_sale_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flash_sale_settings
    ADD CONSTRAINT flash_sale_settings_pkey PRIMARY KEY (id);


--
-- Name: invoice_settings invoice_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoice_settings
    ADD CONSTRAINT invoice_settings_pkey PRIMARY KEY (id);


--
-- Name: invoices invoices_invoice_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_invoice_number_key UNIQUE (invoice_number);


--
-- Name: invoices invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);


--
-- Name: invoices invoices_public_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_public_token_key UNIQUE (public_token);


--
-- Name: master_products master_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.master_products
    ADD CONSTRAINT master_products_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: opname_scanned_items opname_scanned_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_scanned_items
    ADD CONSTRAINT opname_scanned_items_pkey PRIMARY KEY (id);


--
-- Name: opname_schedules opname_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_schedules
    ADD CONSTRAINT opname_schedules_pkey PRIMARY KEY (id);


--
-- Name: opname_session_assignments opname_session_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_session_assignments
    ADD CONSTRAINT opname_session_assignments_pkey PRIMARY KEY (id);


--
-- Name: opname_sessions opname_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_sessions
    ADD CONSTRAINT opname_sessions_pkey PRIMARY KEY (id);


--
-- Name: opname_sessions opname_sessions_session_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_sessions
    ADD CONSTRAINT opname_sessions_session_code_key UNIQUE (session_code);


--
-- Name: opname_snapshot_items opname_snapshot_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_snapshot_items
    ADD CONSTRAINT opname_snapshot_items_pkey PRIMARY KEY (id);


--
-- Name: payment_methods payment_methods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_pkey PRIMARY KEY (id);


--
-- Name: rajaongkir_api_keys rajaongkir_api_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rajaongkir_api_keys
    ADD CONSTRAINT rajaongkir_api_keys_pkey PRIMARY KEY (id);


--
-- Name: reviews reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_pkey PRIMARY KEY (id);


--
-- Name: sale_campaign_items sale_campaign_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_campaign_items
    ADD CONSTRAINT sale_campaign_items_pkey PRIMARY KEY (id);


--
-- Name: sale_campaigns sale_campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_campaigns
    ADD CONSTRAINT sale_campaigns_pkey PRIMARY KEY (id);


--
-- Name: service_sparepart_grades service_sparepart_grades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_sparepart_grades
    ADD CONSTRAINT service_sparepart_grades_pkey PRIMARY KEY (grade);


--
-- Name: service_spareparts service_spareparts_jenis_series_grade_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_spareparts
    ADD CONSTRAINT service_spareparts_jenis_series_grade_key UNIQUE (jenis, series, grade);


--
-- Name: service_spareparts service_spareparts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_spareparts
    ADD CONSTRAINT service_spareparts_pkey PRIMARY KEY (id);


--
-- Name: service_vendors service_vendors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_vendors
    ADD CONSTRAINT service_vendors_pkey PRIMARY KEY (id);


--
-- Name: shipping_settings shipping_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_settings
    ADD CONSTRAINT shipping_settings_pkey PRIMARY KEY (id);


--
-- Name: stock_status_labels stock_status_labels_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_status_labels
    ADD CONSTRAINT stock_status_labels_key_key UNIQUE (key);


--
-- Name: stock_status_labels stock_status_labels_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_status_labels
    ADD CONSTRAINT stock_status_labels_pkey PRIMARY KEY (id);


--
-- Name: stock_unit_bc_checks stock_unit_bc_checks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_unit_bc_checks
    ADD CONSTRAINT stock_unit_bc_checks_pkey PRIMARY KEY (id);


--
-- Name: stock_unit_logs stock_unit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_unit_logs
    ADD CONSTRAINT stock_unit_logs_pkey PRIMARY KEY (id);


--
-- Name: stock_unit_qc stock_unit_qc_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_unit_qc
    ADD CONSTRAINT stock_unit_qc_pkey PRIMARY KEY (stock_unit_id);


--
-- Name: stock_units stock_units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_units
    ADD CONSTRAINT stock_units_pkey PRIMARY KEY (id);


--
-- Name: suppliers suppliers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_pkey PRIMARY KEY (id);


--
-- Name: trade_in_requests trade_in_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trade_in_requests
    ADD CONSTRAINT trade_in_requests_pkey PRIMARY KEY (id);


--
-- Name: transaction_bonus_claims transaction_bonus_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_bonus_claims
    ADD CONSTRAINT transaction_bonus_claims_pkey PRIMARY KEY (id);


--
-- Name: transaction_bonus_claims transaction_bonus_claims_transaction_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_bonus_claims
    ADD CONSTRAINT transaction_bonus_claims_transaction_id_key UNIQUE (transaction_id);


--
-- Name: transaction_items transaction_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_items
    ADD CONSTRAINT transaction_items_pkey PRIMARY KEY (id);


--
-- Name: transactions transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_pkey PRIMARY KEY (id);


--
-- Name: transactions transactions_transaction_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_transaction_code_key UNIQUE (transaction_code);


--
-- Name: user_branches user_branches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_branches
    ADD CONSTRAINT user_branches_pkey PRIMARY KEY (id);


--
-- Name: user_branches user_branches_user_id_branch_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_branches
    ADD CONSTRAINT user_branches_user_id_branch_id_key UNIQUE (user_id, branch_id);


--
-- Name: user_profiles user_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_profiles
    ADD CONSTRAINT user_profiles_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_user_id_role_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);


--
-- Name: warranty_claims warranty_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warranty_claims
    ADD CONSTRAINT warranty_claims_pkey PRIMARY KEY (id);


--
-- Name: warranty_labels warranty_labels_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warranty_labels
    ADD CONSTRAINT warranty_labels_key_key UNIQUE (key);


--
-- Name: warranty_labels warranty_labels_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warranty_labels
    ADD CONSTRAINT warranty_labels_pkey PRIMARY KEY (id);


--
-- Name: idx_accessory_stock_ledger_area; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_accessory_stock_ledger_area ON public.accessory_stock_ledger USING btree (master_product_id, stock_area);


--
-- Name: idx_catalog_products_series_warranty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_catalog_products_series_warranty ON public.catalog_products USING btree (catalog_series, catalog_warranty_type);


--
-- Name: idx_catalog_products_status_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_catalog_products_status_name ON public.catalog_products USING btree (catalog_status, display_name);


--
-- Name: idx_cdp_catalog; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cdp_catalog ON public.catalog_distribution_photos USING btree (catalog_product_id, distribution);


--
-- Name: idx_master_products_active_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_master_products_active_category ON public.master_products USING btree (is_active, category);


--
-- Name: idx_master_products_active_notdeleted; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_master_products_active_notdeleted ON public.master_products USING btree (is_active) WHERE (deleted_at IS NULL);


--
-- Name: idx_master_products_series_warranty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_master_products_series_warranty ON public.master_products USING btree (series, warranty_type);


--
-- Name: idx_service_spareparts_grade; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_service_spareparts_grade ON public.service_spareparts USING btree (grade);


--
-- Name: idx_service_spareparts_jenis; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_service_spareparts_jenis ON public.service_spareparts USING btree (jenis);


--
-- Name: idx_service_spareparts_series; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_service_spareparts_series ON public.service_spareparts USING btree (series);


--
-- Name: idx_stock_unit_bc_checks_checked_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_unit_bc_checks_checked_at ON public.stock_unit_bc_checks USING btree (checked_at DESC);


--
-- Name: idx_stock_unit_bc_checks_imei; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_unit_bc_checks_imei ON public.stock_unit_bc_checks USING btree (imei);


--
-- Name: idx_stock_unit_bc_checks_unit; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_stock_unit_bc_checks_unit ON public.stock_unit_bc_checks USING btree (stock_unit_id);


--
-- Name: idx_stock_unit_qc_checked_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_unit_qc_checked_at ON public.stock_unit_qc USING btree (checked_at DESC);


--
-- Name: idx_stock_units_branch; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_branch ON public.stock_units USING btree (branch_id);


--
-- Name: idx_stock_units_branch_product_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_branch_product_status ON public.stock_units USING btree (branch_id, product_id, stock_status);


--
-- Name: idx_stock_units_branch_product_status_covering; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_branch_product_status_covering ON public.stock_units USING btree (branch_id, product_id, stock_status) INCLUDE (selling_price, condition_status);


--
-- Name: idx_stock_units_branch_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_branch_status ON public.stock_units USING btree (branch_id, stock_status);


--
-- Name: idx_stock_units_imei; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_imei ON public.stock_units USING btree (imei);


--
-- Name: idx_stock_units_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_product_id ON public.stock_units USING btree (product_id);


--
-- Name: idx_stock_units_product_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_product_status ON public.stock_units USING btree (product_id, stock_status);


--
-- Name: idx_stock_units_serial; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_serial ON public.stock_units USING btree (serial_number);


--
-- Name: idx_stock_units_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_status ON public.stock_units USING btree (stock_status);


--
-- Name: idx_stock_units_stock_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_units_stock_status ON public.stock_units USING btree (stock_status);


--
-- Name: idx_trade_in_requests_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trade_in_requests_created_at ON public.trade_in_requests USING btree (created_at DESC);


--
-- Name: idx_trade_in_requests_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trade_in_requests_phone ON public.trade_in_requests USING btree (customer_phone);


--
-- Name: idx_trade_in_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trade_in_requests_status ON public.trade_in_requests USING btree (status);


--
-- Name: idx_trade_in_requests_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trade_in_requests_user_id ON public.trade_in_requests USING btree (user_id);


--
-- Name: transactions trg_release_stock_on_cancel; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_release_stock_on_cancel AFTER UPDATE OF status ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.release_stock_on_cancel();


--
-- Name: branches update_branches_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_branches_updated_at BEFORE UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: catalog_products update_catalog_products_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_catalog_products_updated_at BEFORE UPDATE ON public.catalog_products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: customer_addresses update_customer_addresses_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_customer_addresses_updated_at BEFORE UPDATE ON public.customer_addresses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: invoice_settings update_invoice_settings_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_invoice_settings_updated_at BEFORE UPDATE ON public.invoice_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: invoices update_invoices_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_invoices_updated_at BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: master_products update_master_products_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_master_products_updated_at BEFORE UPDATE ON public.master_products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: opname_sessions update_opname_sessions_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_opname_sessions_updated_at BEFORE UPDATE ON public.opname_sessions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: payment_methods update_payment_methods_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_payment_methods_updated_at BEFORE UPDATE ON public.payment_methods FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: sale_campaigns update_sale_campaigns_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_sale_campaigns_updated_at BEFORE UPDATE ON public.sale_campaigns FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: service_spareparts update_service_spareparts_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_service_spareparts_updated_at BEFORE UPDATE ON public.service_spareparts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: service_vendors update_service_vendors_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_service_vendors_updated_at BEFORE UPDATE ON public.service_vendors FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_status_labels update_stock_status_labels_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_stock_status_labels_updated_at BEFORE UPDATE ON public.stock_status_labels FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_unit_bc_checks update_stock_unit_bc_checks_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_stock_unit_bc_checks_updated_at BEFORE UPDATE ON public.stock_unit_bc_checks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_unit_qc update_stock_unit_qc_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_stock_unit_qc_updated_at BEFORE UPDATE ON public.stock_unit_qc FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_units update_stock_units_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_stock_units_updated_at BEFORE UPDATE ON public.stock_units FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: suppliers update_suppliers_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_suppliers_updated_at BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: trade_in_requests update_trade_in_requests_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_trade_in_requests_updated_at BEFORE UPDATE ON public.trade_in_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: transactions update_transactions_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_transactions_updated_at BEFORE UPDATE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: user_profiles update_user_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_user_profiles_updated_at BEFORE UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: warranty_claims update_warranty_claims_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_warranty_claims_updated_at BEFORE UPDATE ON public.warranty_claims FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: accessory_stock_ledger accessory_stock_ledger_master_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accessory_stock_ledger
    ADD CONSTRAINT accessory_stock_ledger_master_product_id_fkey FOREIGN KEY (master_product_id) REFERENCES public.master_products(id) ON DELETE RESTRICT;


--
-- Name: accessory_stock_ledger accessory_stock_ledger_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accessory_stock_ledger
    ADD CONSTRAINT accessory_stock_ledger_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE SET NULL;


--
-- Name: bonus_items bonus_items_master_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bonus_items
    ADD CONSTRAINT bonus_items_master_product_id_fkey FOREIGN KEY (master_product_id) REFERENCES public.master_products(id) ON DELETE SET NULL;


--
-- Name: bonus_rules bonus_rules_bonus_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bonus_rules
    ADD CONSTRAINT bonus_rules_bonus_item_id_fkey FOREIGN KEY (bonus_item_id) REFERENCES public.bonus_items(id) ON DELETE CASCADE;


--
-- Name: bonus_rules bonus_rules_master_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bonus_rules
    ADD CONSTRAINT bonus_rules_master_product_id_fkey FOREIGN KEY (master_product_id) REFERENCES public.master_products(id) ON DELETE CASCADE;


--
-- Name: catalog_distribution_photos catalog_distribution_photos_catalog_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_distribution_photos
    ADD CONSTRAINT catalog_distribution_photos_catalog_product_id_fkey FOREIGN KEY (catalog_product_id) REFERENCES public.catalog_products(id) ON DELETE CASCADE;


--
-- Name: catalog_products catalog_products_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_products
    ADD CONSTRAINT catalog_products_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: catalog_products catalog_products_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_products
    ADD CONSTRAINT catalog_products_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.master_products(id);


--
-- Name: invoice_settings invoice_settings_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoice_settings
    ADD CONSTRAINT invoice_settings_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: invoices invoices_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: invoices invoices_transaction_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES public.transactions(id) ON DELETE CASCADE;


--
-- Name: opname_scanned_items opname_scanned_items_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_scanned_items
    ADD CONSTRAINT opname_scanned_items_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.opname_sessions(id) ON DELETE CASCADE;


--
-- Name: opname_scanned_items opname_scanned_items_stock_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_scanned_items
    ADD CONSTRAINT opname_scanned_items_stock_unit_id_fkey FOREIGN KEY (stock_unit_id) REFERENCES public.stock_units(id);


--
-- Name: opname_schedules opname_schedules_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_schedules
    ADD CONSTRAINT opname_schedules_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: opname_session_assignments opname_session_assignments_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_session_assignments
    ADD CONSTRAINT opname_session_assignments_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.opname_sessions(id) ON DELETE CASCADE;


--
-- Name: opname_sessions opname_sessions_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_sessions
    ADD CONSTRAINT opname_sessions_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: opname_snapshot_items opname_snapshot_items_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_snapshot_items
    ADD CONSTRAINT opname_snapshot_items_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: opname_snapshot_items opname_snapshot_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_snapshot_items
    ADD CONSTRAINT opname_snapshot_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.master_products(id);


--
-- Name: opname_snapshot_items opname_snapshot_items_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_snapshot_items
    ADD CONSTRAINT opname_snapshot_items_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.opname_sessions(id) ON DELETE CASCADE;


--
-- Name: opname_snapshot_items opname_snapshot_items_stock_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_snapshot_items
    ADD CONSTRAINT opname_snapshot_items_stock_unit_id_fkey FOREIGN KEY (stock_unit_id) REFERENCES public.stock_units(id);


--
-- Name: opname_snapshot_items opname_snapshot_items_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opname_snapshot_items
    ADD CONSTRAINT opname_snapshot_items_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.stock_units(id);


--
-- Name: payment_methods payment_methods_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: sale_campaign_items sale_campaign_items_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_campaign_items
    ADD CONSTRAINT sale_campaign_items_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.sale_campaigns(id) ON DELETE CASCADE;


--
-- Name: sale_campaign_items sale_campaign_items_catalog_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_campaign_items
    ADD CONSTRAINT sale_campaign_items_catalog_product_id_fkey FOREIGN KEY (catalog_product_id) REFERENCES public.catalog_products(id);


--
-- Name: shipping_settings shipping_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_settings
    ADD CONSTRAINT shipping_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: stock_unit_bc_checks stock_unit_bc_checks_stock_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_unit_bc_checks
    ADD CONSTRAINT stock_unit_bc_checks_stock_unit_id_fkey FOREIGN KEY (stock_unit_id) REFERENCES public.stock_units(id) ON DELETE CASCADE;


--
-- Name: stock_unit_logs stock_unit_logs_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_unit_logs
    ADD CONSTRAINT stock_unit_logs_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.stock_units(id) ON DELETE CASCADE;


--
-- Name: stock_unit_qc stock_unit_qc_stock_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_unit_qc
    ADD CONSTRAINT stock_unit_qc_stock_unit_id_fkey FOREIGN KEY (stock_unit_id) REFERENCES public.stock_units(id) ON DELETE CASCADE;


--
-- Name: stock_units stock_units_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_units
    ADD CONSTRAINT stock_units_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: stock_units stock_units_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_units
    ADD CONSTRAINT stock_units_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.master_products(id) ON DELETE CASCADE;


--
-- Name: stock_units stock_units_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_units
    ADD CONSTRAINT stock_units_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);


--
-- Name: trade_in_requests trade_in_requests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trade_in_requests
    ADD CONSTRAINT trade_in_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: transaction_bonus_claims transaction_bonus_claims_chosen_bonus_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_bonus_claims
    ADD CONSTRAINT transaction_bonus_claims_chosen_bonus_id_fkey FOREIGN KEY (chosen_bonus_id) REFERENCES public.bonus_items(id) ON DELETE SET NULL;


--
-- Name: transaction_bonus_claims transaction_bonus_claims_transaction_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_bonus_claims
    ADD CONSTRAINT transaction_bonus_claims_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES public.transactions(id) ON DELETE CASCADE;


--
-- Name: transaction_items transaction_items_accessory_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_items
    ADD CONSTRAINT transaction_items_accessory_id_fkey FOREIGN KEY (accessory_id) REFERENCES public.master_products(id) ON DELETE SET NULL;


--
-- Name: transaction_items transaction_items_stock_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_items
    ADD CONSTRAINT transaction_items_stock_unit_id_fkey FOREIGN KEY (stock_unit_id) REFERENCES public.stock_units(id);


--
-- Name: transaction_items transaction_items_transaction_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_items
    ADD CONSTRAINT transaction_items_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES public.transactions(id) ON DELETE CASCADE;


--
-- Name: transactions transactions_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);


--
-- Name: user_branches user_branches_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_branches
    ADD CONSTRAINT user_branches_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;


--
-- Name: warranty_claims warranty_claims_repair_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warranty_claims
    ADD CONSTRAINT warranty_claims_repair_branch_id_fkey FOREIGN KEY (repair_branch_id) REFERENCES public.branches(id);


--
-- Name: warranty_claims warranty_claims_service_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warranty_claims
    ADD CONSTRAINT warranty_claims_service_vendor_id_fkey FOREIGN KEY (service_vendor_id) REFERENCES public.service_vendors(id);


--
-- Name: warranty_claims warranty_claims_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warranty_claims
    ADD CONSTRAINT warranty_claims_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.stock_units(id) ON DELETE CASCADE;


--
-- Name: trade_in_requests Admin delete trade_in_requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin delete trade_in_requests" ON public.trade_in_requests FOR DELETE TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: stock_unit_logs Admin insert stock_unit_logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin insert stock_unit_logs" ON public.stock_unit_logs FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: branches Admin manage branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage branches" ON public.branches TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: sale_campaign_items Admin manage campaign_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage campaign_items" ON public.sale_campaign_items TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: sale_campaigns Admin manage campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage campaigns" ON public.sale_campaigns TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: catalog_products Admin manage catalog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage catalog" ON public.catalog_products TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role))) WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: changelog_entries Admin manage changelog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage changelog" ON public.changelog_entries TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: discount_codes Admin manage discount_codes; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage discount_codes" ON public.discount_codes TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role))) WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: flash_sale_settings Admin manage flash_sale; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage flash_sale" ON public.flash_sale_settings TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: invoices Admin manage invoices; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage invoices" ON public.invoices TO authenticated USING (true) WITH CHECK (true);


--
-- Name: master_products Admin manage master_products; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage master_products" ON public.master_products TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role))) WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: opname_scanned_items Admin manage opname_scanned_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage opname_scanned_items" ON public.opname_scanned_items TO authenticated USING (true) WITH CHECK (true);


--
-- Name: opname_schedules Admin manage opname_schedules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage opname_schedules" ON public.opname_schedules TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: opname_sessions Admin manage opname_sessions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage opname_sessions" ON public.opname_sessions TO authenticated USING (true) WITH CHECK (true);


--
-- Name: opname_snapshot_items Admin manage opname_snapshot_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage opname_snapshot_items" ON public.opname_snapshot_items TO authenticated USING (true) WITH CHECK (true);


--
-- Name: payment_methods Admin manage payment_methods; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage payment_methods" ON public.payment_methods TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role))) WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: rajaongkir_api_keys Admin manage rajaongkir_keys; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage rajaongkir_keys" ON public.rajaongkir_api_keys TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: reviews Admin manage reviews; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage reviews" ON public.reviews TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: user_roles Admin manage roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage roles" ON public.user_roles TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: service_vendors Admin manage service_vendors; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage service_vendors" ON public.service_vendors TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: stock_status_labels Admin manage stock_status_labels; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage stock_status_labels" ON public.stock_status_labels TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: stock_unit_bc_checks Admin manage stock_unit_bc_checks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage stock_unit_bc_checks" ON public.stock_unit_bc_checks TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role) OR public.has_role(auth.uid(), 'employee'::public.app_role))) WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role) OR public.has_role(auth.uid(), 'employee'::public.app_role)));


--
-- Name: stock_unit_qc Admin manage stock_unit_qc; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage stock_unit_qc" ON public.stock_unit_qc TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role))) WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: stock_units Admin manage stock_units; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage stock_units" ON public.stock_units TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role))) WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: suppliers Admin manage suppliers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage suppliers" ON public.suppliers TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: transaction_items Admin manage transaction_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage transaction_items" ON public.transaction_items TO authenticated USING (true) WITH CHECK (true);


--
-- Name: transactions Admin manage transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage transactions" ON public.transactions TO authenticated USING (true) WITH CHECK (true);


--
-- Name: user_branches Admin manage user branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage user branches" ON public.user_branches TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: warranty_claims Admin manage warranty_claims; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage warranty_claims" ON public.warranty_claims TO authenticated USING (true) WITH CHECK (true);


--
-- Name: warranty_labels Admin manage warranty_labels; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin manage warranty_labels" ON public.warranty_labels TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: user_profiles Admin read all profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin read all profiles" ON public.user_profiles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: rajaongkir_api_keys Admin read rajaongkir_keys; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin read rajaongkir_keys" ON public.rajaongkir_api_keys FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: shipping_settings Admin read shipping_settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin read shipping_settings" ON public.shipping_settings FOR SELECT TO authenticated USING (true);


--
-- Name: trade_in_requests Admin read trade_in_requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin read trade_in_requests" ON public.trade_in_requests FOR SELECT TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: trade_in_requests Admin update trade_in_requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin update trade_in_requests" ON public.trade_in_requests FOR UPDATE TO authenticated USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role))) WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));


--
-- Name: sale_campaigns Anyone can view active campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Anyone can view active campaigns" ON public.sale_campaigns FOR SELECT USING (true);


--
-- Name: sale_campaign_items Anyone can view campaign items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Anyone can view campaign items" ON public.sale_campaign_items FOR SELECT USING (true);


--
-- Name: flash_sale_settings Anyone can view flash sale settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Anyone can view flash sale settings" ON public.flash_sale_settings FOR SELECT USING (true);


--
-- Name: stock_status_labels Anyone can view status labels; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Anyone can view status labels" ON public.stock_status_labels FOR SELECT USING (true);


--
-- Name: warranty_labels Anyone can view warranty labels; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Anyone can view warranty labels" ON public.warranty_labels FOR SELECT USING (true);


--
-- Name: service_spareparts Auth delete service_spareparts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth delete service_spareparts" ON public.service_spareparts FOR DELETE TO authenticated USING (true);


--
-- Name: accessory_stock_ledger Auth insert accessory_stock_ledger; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth insert accessory_stock_ledger" ON public.accessory_stock_ledger FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: activity_logs Auth insert activity_logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth insert activity_logs" ON public.activity_logs FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: transaction_bonus_claims Auth insert bonus_claims; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth insert bonus_claims" ON public.transaction_bonus_claims FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: service_spareparts Auth insert service_spareparts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth insert service_spareparts" ON public.service_spareparts FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: service_sparepart_grades Auth manage service_sparepart_grades; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth manage service_sparepart_grades" ON public.service_sparepart_grades TO authenticated USING (true) WITH CHECK (true);


--
-- Name: accessory_stock_ledger Auth read accessory_stock_ledger; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read accessory_stock_ledger" ON public.accessory_stock_ledger FOR SELECT TO authenticated USING (true);


--
-- Name: activity_logs Auth read activity_logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read activity_logs" ON public.activity_logs FOR SELECT TO authenticated USING (true);


--
-- Name: transaction_bonus_claims Auth read bonus_claims; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read bonus_claims" ON public.transaction_bonus_claims FOR SELECT TO authenticated USING (true);


--
-- Name: bonus_items Auth read bonus_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read bonus_items" ON public.bonus_items FOR SELECT TO authenticated, anon USING (true);


--
-- Name: bonus_rules Auth read bonus_rules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read bonus_rules" ON public.bonus_rules FOR SELECT TO authenticated, anon USING (true);


--
-- Name: discount_codes Auth read discount_codes; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read discount_codes" ON public.discount_codes FOR SELECT TO authenticated USING (true);


--
-- Name: invoices Auth read invoices; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read invoices" ON public.invoices FOR SELECT TO authenticated USING (true);


--
-- Name: master_products Auth read master_products; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read master_products" ON public.master_products FOR SELECT TO authenticated USING (true);


--
-- Name: opname_scanned_items Auth read opname_scanned_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read opname_scanned_items" ON public.opname_scanned_items FOR SELECT TO authenticated USING (true);


--
-- Name: opname_schedules Auth read opname_schedules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read opname_schedules" ON public.opname_schedules FOR SELECT TO authenticated USING (true);


--
-- Name: opname_sessions Auth read opname_sessions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read opname_sessions" ON public.opname_sessions FOR SELECT TO authenticated USING (true);


--
-- Name: opname_snapshot_items Auth read opname_snapshot_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read opname_snapshot_items" ON public.opname_snapshot_items FOR SELECT TO authenticated USING (true);


--
-- Name: payment_methods Auth read payment_methods; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read payment_methods" ON public.payment_methods FOR SELECT TO authenticated USING (true);


--
-- Name: service_spareparts Auth read service_spareparts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read service_spareparts" ON public.service_spareparts FOR SELECT TO authenticated USING (true);


--
-- Name: service_vendors Auth read service_vendors; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read service_vendors" ON public.service_vendors FOR SELECT TO authenticated USING (true);


--
-- Name: stock_status_labels Auth read stock_status_labels; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read stock_status_labels" ON public.stock_status_labels FOR SELECT TO authenticated USING (true);


--
-- Name: stock_unit_bc_checks Auth read stock_unit_bc_checks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read stock_unit_bc_checks" ON public.stock_unit_bc_checks FOR SELECT TO authenticated USING (true);


--
-- Name: stock_unit_logs Auth read stock_unit_logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read stock_unit_logs" ON public.stock_unit_logs FOR SELECT TO authenticated USING (true);


--
-- Name: stock_unit_qc Auth read stock_unit_qc; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read stock_unit_qc" ON public.stock_unit_qc FOR SELECT TO authenticated USING (true);


--
-- Name: stock_units Auth read stock_units; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read stock_units" ON public.stock_units FOR SELECT TO authenticated USING (true);


--
-- Name: suppliers Auth read suppliers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read suppliers" ON public.suppliers FOR SELECT TO authenticated USING (true);


--
-- Name: transaction_items Auth read transaction_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read transaction_items" ON public.transaction_items FOR SELECT TO authenticated USING (true);


--
-- Name: transactions Auth read transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read transactions" ON public.transactions FOR SELECT TO authenticated USING (true);


--
-- Name: warranty_claims Auth read warranty_claims; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read warranty_claims" ON public.warranty_claims FOR SELECT TO authenticated USING (true);


--
-- Name: warranty_labels Auth read warranty_labels; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth read warranty_labels" ON public.warranty_labels FOR SELECT TO authenticated USING (true);


--
-- Name: service_spareparts Auth update service_spareparts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Auth update service_spareparts" ON public.service_spareparts FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: branches Authenticated read branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated read branches" ON public.branches FOR SELECT TO authenticated USING (true);


--
-- Name: user_roles Authenticated read roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated read roles" ON public.user_roles FOR SELECT TO authenticated USING (true);


--
-- Name: activity_logs Authenticated users can insert activity logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can insert activity logs" ON public.activity_logs FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: stock_unit_logs Authenticated users can insert logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can insert logs" ON public.stock_unit_logs FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: notifications Authenticated users can insert notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can insert notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: sale_campaign_items Authenticated users can manage campaign items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage campaign items" ON public.sale_campaign_items TO authenticated USING (true);


--
-- Name: sale_campaigns Authenticated users can manage campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage campaigns" ON public.sale_campaigns TO authenticated USING (true);


--
-- Name: catalog_products Authenticated users can manage catalog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage catalog" ON public.catalog_products TO authenticated USING (true);


--
-- Name: discount_codes Authenticated users can manage discount codes; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage discount codes" ON public.discount_codes TO authenticated USING (true);


--
-- Name: flash_sale_settings Authenticated users can manage flash sale; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage flash sale" ON public.flash_sale_settings TO authenticated USING (true);


--
-- Name: invoice_settings Authenticated users can manage invoice settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage invoice settings" ON public.invoice_settings TO authenticated USING (true);


--
-- Name: invoices Authenticated users can manage invoices; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage invoices" ON public.invoices TO authenticated USING (true);


--
-- Name: opname_session_assignments Authenticated users can manage opname assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage opname assignments" ON public.opname_session_assignments TO authenticated USING (true);


--
-- Name: opname_schedules Authenticated users can manage opname schedules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage opname schedules" ON public.opname_schedules TO authenticated USING (true);


--
-- Name: opname_sessions Authenticated users can manage opname sessions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage opname sessions" ON public.opname_sessions TO authenticated USING (true);


--
-- Name: payment_methods Authenticated users can manage payment methods; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage payment methods" ON public.payment_methods TO authenticated USING (true);


--
-- Name: master_products Authenticated users can manage products; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage products" ON public.master_products TO authenticated USING (true);


--
-- Name: rajaongkir_api_keys Authenticated users can manage rajaongkir keys; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage rajaongkir keys" ON public.rajaongkir_api_keys TO authenticated USING (true);


--
-- Name: reviews Authenticated users can manage reviews; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage reviews" ON public.reviews TO authenticated USING (true);


--
-- Name: opname_scanned_items Authenticated users can manage scanned items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage scanned items" ON public.opname_scanned_items TO authenticated USING (true);


--
-- Name: service_vendors Authenticated users can manage service vendors; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage service vendors" ON public.service_vendors TO authenticated USING (true);


--
-- Name: opname_snapshot_items Authenticated users can manage snapshot items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage snapshot items" ON public.opname_snapshot_items TO authenticated USING (true);


--
-- Name: stock_status_labels Authenticated users can manage status labels; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage status labels" ON public.stock_status_labels TO authenticated USING (true);


--
-- Name: stock_units Authenticated users can manage stock; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage stock" ON public.stock_units TO authenticated USING (true);


--
-- Name: suppliers Authenticated users can manage suppliers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage suppliers" ON public.suppliers TO authenticated USING (true);


--
-- Name: transaction_items Authenticated users can manage transaction items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage transaction items" ON public.transaction_items TO authenticated USING (true);


--
-- Name: transactions Authenticated users can manage transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage transactions" ON public.transactions TO authenticated USING (true);


--
-- Name: warranty_claims Authenticated users can manage warranty claims; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage warranty claims" ON public.warranty_claims TO authenticated USING (true);


--
-- Name: warranty_labels Authenticated users can manage warranty labels; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can manage warranty labels" ON public.warranty_labels TO authenticated USING (true);


--
-- Name: activity_logs Authenticated users can view activity logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view activity logs" ON public.activity_logs FOR SELECT TO authenticated USING (true);


--
-- Name: catalog_products Authenticated users can view all catalog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view all catalog" ON public.catalog_products FOR SELECT TO authenticated USING (true);


--
-- Name: reviews Authenticated users can view all reviews; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view all reviews" ON public.reviews FOR SELECT TO authenticated USING (true);


--
-- Name: branches Authenticated users can view branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view branches" ON public.branches FOR SELECT TO authenticated USING (true);


--
-- Name: changelog_entries Authenticated users can view changelog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view changelog" ON public.changelog_entries FOR SELECT TO authenticated USING (true);


--
-- Name: discount_codes Authenticated users can view discount codes; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view discount codes" ON public.discount_codes FOR SELECT TO authenticated USING (true);


--
-- Name: invoice_settings Authenticated users can view invoice settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view invoice settings" ON public.invoice_settings FOR SELECT TO authenticated USING (true);


--
-- Name: invoices Authenticated users can view invoices; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view invoices" ON public.invoices FOR SELECT TO authenticated USING (true);


--
-- Name: stock_unit_logs Authenticated users can view logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view logs" ON public.stock_unit_logs FOR SELECT TO authenticated USING (true);


--
-- Name: opname_session_assignments Authenticated users can view opname assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view opname assignments" ON public.opname_session_assignments FOR SELECT TO authenticated USING (true);


--
-- Name: opname_schedules Authenticated users can view opname schedules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view opname schedules" ON public.opname_schedules FOR SELECT TO authenticated USING (true);


--
-- Name: opname_sessions Authenticated users can view opname sessions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view opname sessions" ON public.opname_sessions FOR SELECT TO authenticated USING (true);


--
-- Name: payment_methods Authenticated users can view payment methods; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view payment methods" ON public.payment_methods FOR SELECT TO authenticated USING (true);


--
-- Name: master_products Authenticated users can view products; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view products" ON public.master_products FOR SELECT TO authenticated USING (true);


--
-- Name: user_profiles Authenticated users can view profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view profiles" ON public.user_profiles FOR SELECT TO authenticated USING (true);


--
-- Name: rajaongkir_api_keys Authenticated users can view rajaongkir keys; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view rajaongkir keys" ON public.rajaongkir_api_keys FOR SELECT TO authenticated USING (true);


--
-- Name: user_roles Authenticated users can view roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view roles" ON public.user_roles FOR SELECT TO authenticated USING (true);


--
-- Name: opname_scanned_items Authenticated users can view scanned items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view scanned items" ON public.opname_scanned_items FOR SELECT TO authenticated USING (true);


--
-- Name: service_vendors Authenticated users can view service vendors; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view service vendors" ON public.service_vendors FOR SELECT TO authenticated USING (true);


--
-- Name: opname_snapshot_items Authenticated users can view snapshot items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view snapshot items" ON public.opname_snapshot_items FOR SELECT TO authenticated USING (true);


--
-- Name: stock_units Authenticated users can view stock; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view stock" ON public.stock_units FOR SELECT TO authenticated USING (true);


--
-- Name: suppliers Authenticated users can view suppliers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view suppliers" ON public.suppliers FOR SELECT TO authenticated USING (true);


--
-- Name: transaction_items Authenticated users can view transaction items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view transaction items" ON public.transaction_items FOR SELECT TO authenticated USING (true);


--
-- Name: transactions Authenticated users can view transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view transactions" ON public.transactions FOR SELECT TO authenticated USING (true);


--
-- Name: user_branches Authenticated users can view user_branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view user_branches" ON public.user_branches FOR SELECT TO authenticated USING (true);


--
-- Name: warranty_claims Authenticated users can view warranty claims; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view warranty claims" ON public.warranty_claims FOR SELECT TO authenticated USING (true);


--
-- Name: user_profiles Insert own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Insert own profile" ON public.user_profiles FOR INSERT TO authenticated WITH CHECK ((id = auth.uid()));


--
-- Name: branches Public can view active branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public can view active branches" ON public.branches FOR SELECT TO anon USING ((is_active = true));


--
-- Name: reviews Public can view approved reviews; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public can view approved reviews" ON public.reviews FOR SELECT USING ((is_approved = true));


--
-- Name: invoices Public can view invoices by token; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public can view invoices by token" ON public.invoices FOR SELECT TO anon USING ((public_token IS NOT NULL));


--
-- Name: catalog_products Public can view published catalog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public can view published catalog" ON public.catalog_products FOR SELECT USING (((catalog_status = 'published'::text) AND (publish_to_web = true)));


--
-- Name: trade_in_requests Public create trade_in_requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public create trade_in_requests" ON public.trade_in_requests FOR INSERT TO authenticated, anon WITH CHECK (true);


--
-- Name: avatars Public read avatars; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read avatars" ON public.avatars FOR SELECT TO authenticated, anon USING (true);


--
-- Name: sale_campaign_items Public read campaign_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read campaign_items" ON public.sale_campaign_items FOR SELECT TO authenticated, anon USING (true);


--
-- Name: sale_campaigns Public read campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read campaigns" ON public.sale_campaigns FOR SELECT TO authenticated, anon USING (true);


--
-- Name: catalog_products Public read catalog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read catalog" ON public.catalog_products FOR SELECT TO authenticated, anon USING (true);


--
-- Name: changelog_entries Public read changelog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read changelog" ON public.changelog_entries FOR SELECT TO authenticated, anon USING (true);


--
-- Name: flash_sale_settings Public read flash_sale; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read flash_sale" ON public.flash_sale_settings FOR SELECT TO authenticated, anon USING (true);


--
-- Name: reviews Public read reviews; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read reviews" ON public.reviews FOR SELECT TO authenticated, anon USING (true);


--
-- Name: shipping_settings Super admin manage shipping_settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manage shipping_settings" ON public.shipping_settings TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: branches Super admins can manage branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admins can manage branches" ON public.branches TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: changelog_entries Super admins can manage changelog; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admins can manage changelog" ON public.changelog_entries TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: user_roles Super admins can manage roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admins can manage roles" ON public.user_roles TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: user_branches Super admins can manage user_branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admins can manage user_branches" ON public.user_branches TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: accessory_stock_ledger SuperAdmin manage accessory_stock_ledger; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "SuperAdmin manage accessory_stock_ledger" ON public.accessory_stock_ledger TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: transaction_bonus_claims SuperAdmin manage bonus_claims; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "SuperAdmin manage bonus_claims" ON public.transaction_bonus_claims TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: bonus_items SuperAdmin manage bonus_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "SuperAdmin manage bonus_items" ON public.bonus_items TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: bonus_rules SuperAdmin manage bonus_rules; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "SuperAdmin manage bonus_rules" ON public.bonus_rules TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));


--
-- Name: notifications System insert notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "System insert notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: user_profiles Users can insert own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert own profile" ON public.user_profiles FOR INSERT TO authenticated WITH CHECK ((auth.uid() = id));


--
-- Name: customer_addresses Users can manage own addresses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can manage own addresses" ON public.customer_addresses TO authenticated USING ((auth.uid() = user_id));


--
-- Name: notifications Users can update own notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE TO authenticated USING ((auth.uid() = user_id));


--
-- Name: user_profiles Users can update own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own profile" ON public.user_profiles FOR UPDATE TO authenticated USING ((auth.uid() = id));


--
-- Name: customer_addresses Users can view own addresses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own addresses" ON public.customer_addresses FOR SELECT TO authenticated USING ((auth.uid() = user_id));


--
-- Name: notifications Users can view own notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own notifications" ON public.notifications FOR SELECT TO authenticated USING ((auth.uid() = user_id));


--
-- Name: customer_addresses Users manage own addresses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users manage own addresses" ON public.customer_addresses TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: customer_addresses Users read own addresses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own addresses" ON public.customer_addresses FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: user_branches Users read own branches; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own branches" ON public.user_branches FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: notifications Users read own notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: user_profiles Users read own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own profile" ON public.user_profiles FOR SELECT TO authenticated USING ((id = auth.uid()));


--
-- Name: notifications Users update own notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE TO authenticated USING ((user_id = auth.uid()));


--
-- Name: user_profiles Users update own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users update own profile" ON public.user_profiles FOR UPDATE TO authenticated USING ((id = auth.uid()));


--
-- Name: accessory_stock_ledger; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.accessory_stock_ledger ENABLE ROW LEVEL SECURITY;

--
-- Name: activity_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: avatars; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.avatars ENABLE ROW LEVEL SECURITY;

--
-- Name: bonus_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.bonus_items ENABLE ROW LEVEL SECURITY;

--
-- Name: bonus_rules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.bonus_rules ENABLE ROW LEVEL SECURITY;

--
-- Name: branches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

--
-- Name: catalog_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.catalog_products ENABLE ROW LEVEL SECURITY;

--
-- Name: changelog_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.changelog_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_addresses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

--
-- Name: discount_codes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.discount_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: flash_sale_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.flash_sale_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: invoice_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invoice_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: invoices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

--
-- Name: master_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.master_products ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: opname_scanned_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.opname_scanned_items ENABLE ROW LEVEL SECURITY;

--
-- Name: opname_schedules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.opname_schedules ENABLE ROW LEVEL SECURITY;

--
-- Name: opname_session_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.opname_session_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: opname_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.opname_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: opname_snapshot_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.opname_snapshot_items ENABLE ROW LEVEL SECURITY;

--
-- Name: payment_methods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

--
-- Name: rajaongkir_api_keys; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.rajaongkir_api_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: reviews; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

--
-- Name: sale_campaign_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sale_campaign_items ENABLE ROW LEVEL SECURITY;

--
-- Name: sale_campaigns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sale_campaigns ENABLE ROW LEVEL SECURITY;

--
-- Name: service_sparepart_grades; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.service_sparepart_grades ENABLE ROW LEVEL SECURITY;

--
-- Name: service_spareparts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.service_spareparts ENABLE ROW LEVEL SECURITY;

--
-- Name: service_vendors; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.service_vendors ENABLE ROW LEVEL SECURITY;

--
-- Name: shipping_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shipping_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_status_labels; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_status_labels ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_unit_bc_checks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_unit_bc_checks ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_unit_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_unit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_unit_qc; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_unit_qc ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_units; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_units ENABLE ROW LEVEL SECURITY;

--
-- Name: suppliers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

--
-- Name: trade_in_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.trade_in_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: transaction_bonus_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.transaction_bonus_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: transaction_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.transaction_items ENABLE ROW LEVEL SECURITY;

--
-- Name: transactions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: user_branches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_branches ENABLE ROW LEVEL SECURITY;

--
-- Name: user_profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

--
-- Name: warranty_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.warranty_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: warranty_labels; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.warranty_labels ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict a5bHvN9V7bqM9DVoJsvmvTidv6DnrzLM2WprHu6BfJuAyAgPsNMcK5CrY1ZystR

