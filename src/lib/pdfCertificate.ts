import { jsPDF } from 'jspdf';
import type { CertificateItem } from '../types.ts';

type CertificateLike = CertificateItem & { event_title?: string | null };

export function downloadCertificatePdf(
  cert: CertificateLike,
  collegeLogoDataUrl?: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  const studentName = String(cert.student_name ?? '').trim() || 'Student';
  const usn = String(cert.usn ?? '').trim() || 'N/A';
  const department = String(cert.department ?? '').trim() || 'Engineering';
  const eventTitle =
    String(cert.title_en ?? cert.event_title ?? '').trim() || 'Campus Event';
  const eventDate = String(cert.event_date ?? '').trim() || 'N/A';
  const certCode = String(cert.certificate_code ?? '').trim() || 'AMCEC-CERT';
  const issuedDate =
    String(cert.issued_at ?? '').trim().slice(0, 10) ||
    new Date().toISOString().slice(0, 10);

  // Outer institutional border (Dark Navy & Gold)
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, w, h, 'F');

  doc.setDrawColor(11, 29, 58);
  doc.setLineWidth(2.2);
  doc.rect(10, 10, w - 20, h - 20);

  doc.setDrawColor(217, 138, 22);
  doc.setLineWidth(0.8);
  doc.rect(14, 14, w - 28, h - 28);

  // Header band
  doc.setFillColor(11, 29, 58);
  doc.rect(14, 14, w - 28, 30, 'F');

  let renderedLogo = false;
  if (collegeLogoDataUrl && collegeLogoDataUrl.startsWith('data:image/')) {
    try {
      const fmt = collegeLogoDataUrl.includes('image/png')
        ? 'PNG'
        : collegeLogoDataUrl.includes('image/webp')
          ? 'WEBP'
          : 'JPEG';
      doc.addImage(collegeLogoDataUrl, fmt, 20, 17, 24, 24);
      renderedLogo = true;
    } catch {
      renderedLogo = false;
    }
  }

  if (!renderedLogo) {
    doc.setDrawColor(217, 138, 22);
    doc.setLineWidth(0.6);
    doc.rect(20, 18, 22, 22);
    doc.setTextColor(217, 138, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('AMCEC', 31, 30.5, { align: 'center' });
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('AMC ENGINEERING COLLEGE, BENGALURU', w / 2 + 6, 27, { align: 'center' });

  doc.setTextColor(245, 196, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('AMC CAMPUS HUB  |  ONE CAMPUS. MANY EVENTS. ONE HUB.', w / 2 + 6, 36, { align: 'center' });

  // Certificate Title
  doc.setTextColor(11, 29, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text('CERTIFICATE OF PARTICIPATION', w / 2, 64, { align: 'center' });

  doc.setDrawColor(217, 138, 22);
  doc.setLineWidth(0.7);
  doc.line(w / 2 - 48, 69, w / 2 + 48, 69);

  // Body statement
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(51, 65, 85);
  doc.text('This is to certify that', w / 2, 84, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(11, 29, 58);
  doc.text(studentName.toUpperCase(), w / 2, 97, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(`USN: ${usn}   |   Department: ${department}`, w / 2, 106, { align: 'center' });

  doc.setFontSize(13);
  doc.setTextColor(51, 65, 85);
  doc.text('has actively participated in the campus event', w / 2, 120, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(217, 138, 22);
  const titleLinesRaw = doc.splitTextToSize(eventTitle, w - 56) as string[];
  const titleLines = titleLinesRaw.length > 0 ? titleLinesRaw.slice(0, 2) : ['Campus Event'];
  doc.text(titleLines, w / 2, 132, { align: 'center' });

  const dateLineY = titleLines.length > 1 ? 149 : 143;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(51, 65, 85);
  doc.text(`held on ${eventDate} at AMC Engineering College, Bengaluru, Karnataka.`, w / 2, dateLineY, {
    align: 'center',
  });

  // Footer signatures & Certificate ID
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.line(28, 174, 88, 174);
  doc.line(w - 88, 174, w - 28, 174);

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text('Event Coordinator', 58, 180, { align: 'center' });
  doc.text('Principal / Dean (Student Affairs)', w - 58, 180, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Certificate ID: ${certCode}`, w / 2, 174, { align: 'center' });
  doc.text(`Issued: ${issuedDate}`, w / 2, 180, { align: 'center' });

  const safeFileCode = certCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeFileUsn = usn.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeFileCode}_${safeFileUsn}.pdf`);
}
