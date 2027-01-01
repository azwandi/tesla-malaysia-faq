import { supabase } from '@/integrations/supabase/client';
import type { Json, Tables } from '@/integrations/supabase/types';
import { logError } from '@/lib/logger';

export interface FAQ {
  id: string;
  slug: string;
  question: string;
  answer: string;
  tags: string[];
  affected_models: string[];
  category: string;
  competitor_info?: Json;
  is_published?: boolean;
  featured?: boolean;
  created_at?: string;
  updated_at?: string;
}

// tags, affected_models, category and is_published are nullable in the database,
// but the UI relies on them being set
export const normalizeFAQ = (row: Tables<'faqs'>): FAQ => ({
  ...row,
  tags: row.tags ?? [],
  affected_models: row.affected_models ?? [],
  category: row.category ?? '',
  is_published: row.is_published ?? false,
});

// Fetch FAQs from Supabase
export const fetchFAQs = async (): Promise<FAQ[]> => {
  const { data, error } = await supabase
    .from('faqs')
    .select('*')
    .eq('is_published', true)
    .order('created_at', { ascending: false });

  if (error) {
    logError('Error fetching FAQs:', error);
    return [];
  }

  return (data || []).map(normalizeFAQ);
};

export const searchFAQs = async (query: string): Promise<FAQ[]> => {
  if (!query.trim()) {
    return fetchFAQs();
  }
  
  // Escape LIKE wildcards, then quote the value so PostgREST treats characters
  // such as commas and parentheses ("RM1,000") as text and not filter syntax
  const likeTerm = query.trim().replace(/[\\%_]/g, '\\$&');
  const pattern = `"%${likeTerm.replace(/[\\"]/g, '\\$&')}%"`;

  const { data, error } = await supabase
    .from('faqs')
    .select('*')
    .eq('is_published', true)
    .or(`question.ilike.${pattern},answer.ilike.${pattern}`)
    .order('created_at', { ascending: false });

  if (error) {
    logError('Error searching FAQs:', error);
    return [];
  }

  return (data || []).map(normalizeFAQ);
};

export const getFAQBySlug = async (slug: string): Promise<FAQ | null> => {
  const { data, error } = await supabase
    .from('faqs')
    .select('*')
    .eq('slug', slug)
    .eq('is_published', true)
    .single();

  if (error) {
    logError('Error fetching FAQ by slug:', error);
    return null;
  }

  return data ? normalizeFAQ(data) : null;
};

// Fetch all unique tags from published FAQs
export const fetchAllTags = async (): Promise<string[]> => {
  const { data, error } = await supabase
    .from('faqs')
    .select('tags')
    .eq('is_published', true);

  if (error) {
    logError('Error fetching tags:', error);
    return [];
  }

  // Extract and flatten all tags, then get unique ones
  const allTags = (data || []).flatMap(faq => faq.tags || []);
  return [...new Set(allTags)].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
};

// Fetch related FAQs by shared tags or same category, excluding current FAQ
export const fetchRelatedFAQs = async (currentSlug: string, tags: string[], category: string): Promise<FAQ[]> => {
  const results: FAQ[] = [];
  const seen = new Set<string>();

  // Try to find FAQs sharing at least one tag
  if (tags.length > 0) {
    const { data } = await supabase
      .from('faqs')
      .select('*')
      .eq('is_published', true)
      .neq('slug', currentSlug)
      .overlaps('tags', tags)
      .limit(4);

    for (const faq of data || []) {
      if (!seen.has(faq.id)) {
        seen.add(faq.id);
        results.push(normalizeFAQ(faq));
      }
    }
  }

  // Top up from same category if we have fewer than 4
  if (results.length < 4 && category) {
    const { data } = await supabase
      .from('faqs')
      .select('*')
      .eq('is_published', true)
      .neq('slug', currentSlug)
      .eq('category', category)
      .limit(4 - results.length);

    for (const faq of data || []) {
      if (!seen.has(faq.id)) {
        seen.add(faq.id);
        results.push(normalizeFAQ(faq));
      }
    }
  }

  return results.slice(0, 4);
};

// Search FAQs by tag
export const searchFAQsByTag = async (tag: string): Promise<FAQ[]> => {
  const { data, error } = await supabase
    .from('faqs')
    .select('*')
    .eq('is_published', true)
    .contains('tags', [tag])
    .order('created_at', { ascending: false });

  if (error) {
    logError('Error searching FAQs by tag:', error);
    return [];
  }

  return (data || []).map(normalizeFAQ);
};

// Search FAQs by category
export const searchFAQsByCategory = async (category: string): Promise<FAQ[]> => {
  const { data, error } = await supabase
    .from('faqs')
    .select('*')
    .eq('is_published', true)
    .eq('category', category)
    .order('created_at', { ascending: false });

  if (error) {
    logError('Error searching FAQs by category:', error);
    return [];
  }

  return (data || []).map(normalizeFAQ);
};

// Fetch featured FAQs for homepage
export const fetchFeaturedFAQs = async (): Promise<FAQ[]> => {
  const { data, error } = await supabase
    .from('faqs')
    .select('*')
    .eq('is_published', true)
    .eq('featured', true)
    .order('updated_at', { ascending: false })
    .limit(9);

  if (error) {
    logError('Error fetching featured FAQs:', error);
    return [];
  }

  return (data || []).map(normalizeFAQ);
};

export const faqCategories = [
  "Buying & Ownership",
  "Charging & Battery", 
  "Driving & Features",
  "Maintenance & Service",
  "Safety & Security",
  "Models & Variants",
  "Costs & Savings",
  "Fun & Extras"
];

// Fetch total count of published FAQs
export const fetchFAQsCount = async (): Promise<number> => {
  const { count, error } = await supabase
    .from('faqs')
    .select('*', { count: 'exact', head: true })
    .eq('is_published', true);

  if (error) {
    logError('Error fetching FAQ count:', error);
    return 0;
  }

  return count || 0;
};

// Fetch FAQ count by category
export const fetchFAQsCountByCategory = async (category: string): Promise<number> => {
  const { count, error } = await supabase
    .from('faqs')
    .select('*', { count: 'exact', head: true })
    .eq('is_published', true)
    .eq('category', category);

  if (error) {
    logError('Error fetching FAQ count by category:', error);
    return 0;
  }

  return count || 0;
};

// Matched as exact phrases, so only use terms that appear in published FAQs
export const popularSearchTerms = [
  "Model 3",
  "Model Y",
  "FSD",
  "road tax",
  "home charging",
  "Supercharger",
  "insurance",
  "trade-in",
  "warranty",
  "range",
  "safety"
];
