import React, { useState } from 'react';
import { Star, X } from 'lucide-react';
import { submitEventFeedback } from '../lib/campusFirestore.ts';
import { formatReadableError } from '../lib/firebase.ts';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import type { CampusEvent, UserSession } from '../types.ts';

interface FeedbackModalProps {
  event: CampusEvent | null;
  student: UserSession | null;
  lang: LanguageCode;
  onClose: () => void;
  onSubmitted: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ event, student, lang, onClose, onSubmitted }) => {
  const t = getDict(lang);
  const [rating, setRating] = useState(5);
  const [experience, setExperience] = useState('Excellent');
  const [comments, setComments] = useState('');
  const [suggestions, setSuggestions] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!event || !student) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await submitEventFeedback(event, student, {
        rating,
        overall_experience: experience,
        comments,
        suggestions,
      });
      onSubmitted();
      onClose();
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 bg-[#0B1D3A] text-white flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">{t.feedback.title}</h2>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="font-semibold text-sm text-[#0B1D3A]">
            {pickLocalized(lang, event.title_en, event.title_kn, event.title_hi)}
          </p>

          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2.5">{error}</p>}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">{t.feedback.rating}</label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1"
                  aria-label={`${star} stars`}
                >
                  <Star
                    className={`w-6 h-6 ${
                      star <= rating ? 'fill-[#D98A16] text-[#D98A16]' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t.feedback.experience}</label>
            <select
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Excellent">Excellent</option>
              <option value="Good">Good</option>
              <option value="Satisfactory">Satisfactory</option>
              <option value="Needs Improvement">Needs Improvement</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t.feedback.comments}</label>
            <textarea
              required
              rows={3}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t.feedback.suggestions}</label>
            <textarea
              rows={2}
              value={suggestions}
              onChange={(e) => setSuggestions(e.target.value)}
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
            >
              {loading ? t.common.loading : t.feedback.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
