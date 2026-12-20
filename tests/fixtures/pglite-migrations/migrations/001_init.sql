CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE clientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  razon_social varchar(200) NOT NULL,
  estado varchar(20) NOT NULL DEFAULT 'ACTIVO',
  actualizado timestamptz
);
COMMENT ON TABLE clientes IS 'Clientes de la empresa.';
COMMENT ON COLUMN clientes.razon_social IS 'Nombre legal.';

CREATE TABLE pedidos (
  id serial PRIMARY KEY,
  cliente_id uuid NOT NULL REFERENCES clientes(id),
  total numeric(12,2) NOT NULL CHECK (total >= 0)
);
CREATE INDEX pedidos_cliente_idx ON pedidos (cliente_id);

CREATE FUNCTION touch_updated() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.actualizado := now();
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION touch_updated() IS 'Actualiza la marca de tiempo.';

CREATE TRIGGER clientes_touch BEFORE UPDATE ON clientes FOR EACH ROW EXECUTE FUNCTION touch_updated();
