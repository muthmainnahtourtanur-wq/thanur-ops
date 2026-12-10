-- ============================================================================
-- STRUKTUR DATABASE PRODUKSI — PT TANUR MUTHMAINNAH TOUR (PostgreSQL / D1)
-- Generated: 2026-12-10T08:43:52.784Z
-- ============================================================================

CREATE TABLE users (
  id UUID PRIMARY KEY,
  username VARCHAR(64) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(140) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'PETUGAS_SCAN',
  allowed_modules JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE departure_batches (
  id UUID PRIMARY KEY,
  code VARCHAR(64) UNIQUE NOT NULL,
  title VARCHAR(200) NOT NULL,
  departure_date VARCHAR(20) NOT NULL,
  airline VARCHAR(120) NOT NULL,
  return_airline VARCHAR(120) NOT NULL,
  hotel_madinah VARCHAR(120),
  hotel_makkah VARCHAR(120),
  drive_folder_id VARCHAR(128),
  lead_tour_leader_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pilgrims (
  id UUID PRIMARY KEY,
  batch_id UUID NOT NULL REFERENCES departure_batches(id) ON DELETE CASCADE,
  no_urut INT NOT NULL,
  md VARCHAR(60),
  nama VARCHAR(160) NOT NULL,
  paket VARCHAR(30) DEFAULT 'bronze',
  gender VARCHAR(4),
  tempat_lahir VARCHAR(80),
  tgl_lahir VARCHAR(16),
  paspor_no VARCHAR(32),
  issue_office VARCHAR(80),
  issue_date VARCHAR(16),
  expired VARCHAR(16),
  hubungan_keluarga VARCHAR(40) DEFAULT 'JAMAAH',
  is_seat_open BOOLEAN DEFAULT FALSE
);

CREATE TABLE bus_groups (
  id UUID PRIMARY KEY,
  batch_id UUID NOT NULL REFERENCES departure_batches(id) ON DELETE CASCADE,
  bus_name VARCHAR(120) NOT NULL,
  member_pilgrim_ids JSONB NOT NULL DEFAULT '[]'
);

CREATE TABLE hotel_rooms (
  id UUID PRIMARY KEY,
  batch_id UUID NOT NULL REFERENCES departure_batches(id) ON DELETE CASCADE,
  region VARCHAR(32) NOT NULL,
  hotel_name VARCHAR(140) NOT NULL,
  date_range VARCHAR(64),
  room_type VARCHAR(16) NOT NULL,
  room_no VARCHAR(24),
  occupant_ids JSONB NOT NULL DEFAULT '[]',
  include_muthowif BOOLEAN DEFAULT TRUE,
  remark TEXT
);

CREATE TABLE checkpoint_attendances (
  id UUID PRIMARY KEY,
  batch_id UUID NOT NULL REFERENCES departure_batches(id) ON DELETE CASCADE,
  pilgrim_id UUID NOT NULL REFERENCES pilgrims(id) ON DELETE CASCADE,
  checkpoint_name VARCHAR(140) NOT NULL,
  is_present BOOLEAN DEFAULT FALSE,
  checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE baggage_tags (
  id UUID PRIMARY KEY,
  pilgrim_id UUID NOT NULL REFERENCES pilgrims(id) ON DELETE CASCADE,
  tag_code VARCHAR(64) UNIQUE NOT NULL,
  item_type VARCHAR(100) NOT NULL,
  phase VARCHAR(16) DEFAULT 'BERANGKAT',
  last_checkpoint VARCHAR(140),
  is_lost BOOLEAN DEFAULT FALSE
);

CREATE TABLE baggage_scan_events (
  id UUID PRIMARY KEY,
  baggage_tag_id UUID NOT NULL REFERENCES baggage_tags(id) ON DELETE CASCADE,
  phase VARCHAR(16) NOT NULL,
  checkpoint VARCHAR(140) NOT NULL,
  scanned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  scanned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pilgrim_documents (
  id UUID PRIMARY KEY,
  pilgrim_id UUID NOT NULL REFERENCES pilgrims(id) ON DELETE CASCADE,
  doc_slot VARCHAR(32) NOT NULL,
  drive_subfolder VARCHAR(32) NOT NULL,
  file_name VARCHAR(180) NOT NULL,
  mime_type VARCHAR(64),
  saved_to_drive BOOLEAN DEFAULT FALSE
);

CREATE TABLE master_references (
  id UUID PRIMARY KEY,
  category VARCHAR(32) NOT NULL,
  region VARCHAR(32),
  label VARCHAR(160) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_label VARCHAR(120),
  module VARCHAR(64) NOT NULL,
  detail TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
