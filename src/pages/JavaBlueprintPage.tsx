import React from 'react';
import { Download } from 'lucide-react';

const MYSQL_SCHEMA_SCRIPT = `-- AMC CAMPUS HUB - MySQL 8.0 Database Creation Script
-- AMC Engineering College, Bengaluru

CREATE DATABASE IF NOT EXISTS amc_campus_hub CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE amc_campus_hub;

CREATE TABLE students (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  usn VARCHAR(20) NOT NULL UNIQUE,
  department VARCHAR(60) NOT NULL,
  year TINYINT NOT NULL,
  section VARCHAR(10) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  preferred_lang ENUM('en', 'kn', 'hi') DEFAULT 'en',
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  role ENUM('super_admin', 'organizer') DEFAULT 'super_admin',
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE event_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(60) NOT NULL UNIQUE,
  name_en VARCHAR(120) NOT NULL,
  name_kn VARCHAR(160) NOT NULL,
  name_hi VARCHAR(160) NOT NULL
);

CREATE TABLE venues (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name_en VARCHAR(160) NOT NULL,
  name_kn VARCHAR(200) NOT NULL,
  name_hi VARCHAR(200) NOT NULL,
  building_name VARCHAR(140) NOT NULL,
  floor_number VARCHAR(60) NOT NULL,
  room_number VARCHAR(80) NOT NULL,
  venue_type VARCHAR(60) NOT NULL,
  capacity INT NOT NULL DEFAULT 100
);

CREATE TABLE events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  venue_id INT NOT NULL,
  title_en VARCHAR(200) NOT NULL,
  title_kn VARCHAR(250) NOT NULL,
  title_hi VARCHAR(250) NOT NULL,
  description_en TEXT NOT NULL,
  description_kn TEXT NOT NULL,
  description_hi TEXT NOT NULL,
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  registration_deadline DATE NOT NULL,
  department VARCHAR(100) NOT NULL,
  max_seats INT NOT NULL,
  registered_count INT NOT NULL DEFAULT 0,
  is_team_event TINYINT(1) DEFAULT 0,
  min_team_size TINYINT DEFAULT 1,
  max_team_size TINYINT DEFAULT 1,
  status ENUM('upcoming', 'completed', 'cancelled') DEFAULT 'upcoming',
  FOREIGN KEY (category_id) REFERENCES event_categories(id),
  FOREIGN KEY (venue_id) REFERENCES venues(id),
  INDEX idx_events_date (event_date)
);

CREATE TABLE teams (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  team_name VARCHAR(120) NOT NULL,
  leader_student_id INT NOT NULL,
  UNIQUE KEY uq_event_team (event_id, team_name),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (leader_student_id) REFERENCES students(id)
);

CREATE TABLE team_members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  team_id INT NOT NULL,
  member_name VARCHAR(150) NOT NULL,
  member_usn VARCHAR(20) NOT NULL,
  is_leader TINYINT(1) DEFAULT 0,
  UNIQUE KEY uq_team_member (team_id, member_usn),
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
);

CREATE TABLE registrations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  registration_code VARCHAR(40) NOT NULL UNIQUE,
  event_id INT NOT NULL,
  student_id INT NOT NULL,
  team_id INT NULL,
  qr_payload VARCHAR(500) NOT NULL,
  status ENUM('confirmed', 'cancelled') DEFAULT 'confirmed',
  registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL,
  INDEX idx_reg_student (student_id)
);

CREATE TABLE waiting_list (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  student_id INT NOT NULL,
  position INT NOT NULL,
  status ENUM('waiting', 'offered', 'confirmed', 'expired', 'cancelled') DEFAULT 'waiting',
  offer_expires_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  registration_id INT NOT NULL UNIQUE,
  event_id INT NOT NULL,
  student_id INT NOT NULL,
  marked_by_admin_id INT NULL,
  marked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_att_event_student (event_id, student_id),
  FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NULL,
  title_en VARCHAR(200) NOT NULL,
  title_kn VARCHAR(250) NOT NULL,
  title_hi VARCHAR(250) NOT NULL,
  message_en TEXT NOT NULL,
  message_kn TEXT NOT NULL,
  message_hi TEXT NOT NULL,
  is_read TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE certificates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  certificate_code VARCHAR(50) NOT NULL UNIQUE,
  registration_id INT NOT NULL UNIQUE,
  event_id INT NOT NULL,
  student_id INT NOT NULL,
  issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE feedback (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  student_id INT NOT NULL,
  rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  overall_experience VARCHAR(80) NOT NULL,
  comments TEXT NOT NULL,
  suggestions TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_feedback_student_event (event_id, student_id),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);
`;

export const JavaBlueprintPage: React.FC = () => {
  const downloadSql = () => {
    const blob = new Blob([MYSQL_SCHEMA_SCRIPT], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'amc_campus_hub_mysql.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1D3A]">
              MySQL Schema & Java Servlet / Tomcat Reference
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Downloadable 13-table MySQL DDL script and JDBC / Apache Tomcat deployment guide for your college micro-project submission.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadSql}
            className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            Download MySQL Script (.sql)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div>
            <p className="font-bold text-[#0B1D3A] mb-1">JDBC & Apache Tomcat Setup</p>
            <ul className="space-y-1 list-disc pl-4">
              <li>JDBC Driver: <code>com.mysql.cj.jdbc.Driver</code> (mysql-connector-j-8.x.jar in WEB-INF/lib)</li>
              <li>Connection URL: <code>jdbc:mysql://localhost:3306/amc_campus_hub?useUnicode=true&characterEncoding=UTF-8</code></li>
              <li>Seat Transactions: <code>conn.setAutoCommit(false)</code> with <code>SELECT ... FOR UPDATE</code></li>
              <li>QR & PDF Libraries: ZXing Core + JavaSE, OpenPDF / iText</li>
            </ul>
          </div>
          <div>
            <p className="font-bold text-[#0B1D3A] mb-1">Verification & Testing Checklist</p>
            <ul className="space-y-1 list-disc pl-4">
              <li>Run <code>amc_campus_hub_mysql.sql</code> in MySQL Workbench or CLI</li>
              <li>Deploy WAR / Exploded WebApp to Apache Tomcat 10+ on UTF-8 connector</li>
              <li>Test Student Signup (unique USN check), Seat Allocation, and Waiting List</li>
              <li>Test Admin QR Scanner attendance check-in and PDF Certificate Verification</li>
            </ul>
          </div>
        </div>

        <pre className="p-4 rounded-lg bg-[#0B1D3A] text-slate-100 text-xs font-mono overflow-x-auto max-h-[420px]">
          {MYSQL_SCHEMA_SCRIPT}
        </pre>
      </div>
    </div>
  );
};
