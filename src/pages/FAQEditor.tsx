import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, Link, useLocation } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { logError } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Save, ArrowLeft, X } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AdminHeader } from '@/components/AdminHeader';
import { faqCategories, normalizeFAQ, type FAQ } from '@/data/faqs';

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const NEW_FAQ: FAQ = {
  id: '',
  slug: '',
  question: '',
  answer: '',
  tags: [],
  affected_models: ['Model 3', 'Model Y'],
  category: faqCategories[0], // Default to first category
  is_published: true,
  featured: false,
  created_at: '',
  updated_at: '',
};

// Returns the saved draft, or null (and discards it) if it is expired or malformed
const loadDraft = (storageKey: string): FAQ | null => {
  try {
    const { data, savedAt } = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (
      Date.now() - savedAt < DRAFT_TTL_MS &&
      ['slug', 'question', 'answer', 'category'].every(key => typeof data[key] === 'string') &&
      Array.isArray(data.tags) &&
      Array.isArray(data.affected_models)
    ) {
      return data;
    }
  } catch {
    // Unreadable draft: fall through and discard it
  }
  localStorage.removeItem(storageKey);
  return null;
};

const FAQEditor = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const [faq, setFaq] = useState<FAQ | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tagsInput, setTagsInput] = useState('');
  // The FAQ as loaded, used to tell real edits from an untouched form
  const pristine = useRef('');
  const isEditing = !!slug;
  
  // localStorage key for persisting form data
  const storageKey = `faq-editor-${isEditing ? slug : 'new'}`;

  // Keep a draft in localStorage while there are unsaved edits
  useEffect(() => {
    if (!faq || loading) return;
    if (JSON.stringify(faq) === pristine.current) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, JSON.stringify({ data: faq, savedAt: Date.now() }));
    }
  }, [faq, storageKey, loading]);

  // Sync input states with FAQ data
  useEffect(() => {
    if (faq) {
      setTagsInput(faq.tags.join(', '));
    }
  }, [faq]);

  useEffect(() => {
    const openEditor = (original: FAQ) => {
      pristine.current = JSON.stringify(original);
      const draft = loadDraft(storageKey);
      setFaq(draft ?? original);
      setLoading(false);
      if (draft) {
        toast({
          title: "Draft Restored",
          description: "Your unsaved changes have been restored.",
        });
      }
    };

    if (!slug) {
      openEditor(NEW_FAQ);
      return;
    }

    let cancelled = false;
    const fetchFAQ = async () => {
      const { data, error } = await supabase
        .from('faqs')
        .select('*')
        .eq('slug', slug)
        .single();

      if (cancelled) return;
      if (error) {
        logError('Error fetching FAQ:', error);
        toast({
          title: "Error",
          description: "Failed to fetch FAQ",
          variant: "destructive",
        });
        navigate('/admin');
        return;
      }
      openEditor(normalizeFAQ(data));
    };
    fetchFAQ();
    return () => { cancelled = true; };
  }, [navigate, slug, storageKey, toast]);

  const handleSave = async () => {
    if (!faq) return;

    setSaving(true);
    try {
      if (isEditing) {
        const { error } = await supabase
          .from('faqs')
          .update({
            slug: faq.slug,
            question: faq.question,
            answer: faq.answer,
            tags: faq.tags,
            affected_models: faq.affected_models,
            category: faq.category || null,
            is_published: faq.is_published,
            featured: faq.featured,
          })
          .eq('id', faq.id);

        if (error) throw error;
        toast({ title: "Success", description: "FAQ updated successfully" });
      } else {
        const { error } = await supabase
          .from('faqs')
          .insert([{
            slug: faq.slug,
            question: faq.question,
            answer: faq.answer,
            tags: faq.tags,
            affected_models: faq.affected_models,
            category: faq.category || null,
            is_published: faq.is_published,
            featured: faq.featured,
          }]);

        if (error) throw error;
        toast({ title: "Success", description: "FAQ created successfully" });
      }

      // Clear localStorage after successful save
      localStorage.removeItem(storageKey);
      
      // Navigate back with search filters if they were provided
      const adminState = location.state as { searchQuery?: string; selectedTag?: string; publishedFilter?: string } | undefined;
      if (adminState?.searchQuery || adminState?.selectedTag || adminState?.publishedFilter) {
        navigate('/admin', { state: adminState });
      } else {
        navigate('/admin');
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save FAQ",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    // Clear localStorage when canceling
    localStorage.removeItem(storageKey);
    navigate('/admin');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading FAQ editor...</p>
        </div>
      </div>
    );
  }

  if (!faq) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground">FAQ not found</p>
          <Link to="/admin">
            <Button variant="outline" className="mt-4">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Admin
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <AdminHeader />
      <div className="container mx-auto px-4 py-8 pt-24">
        {/* Page Title */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">
            {isEditing ? 'Edit FAQ' : 'Create New FAQ'}
          </h1>
          <p className="text-muted-foreground">
            {isEditing ? 'Update the FAQ information below' : 'Fill in the details to create a new FAQ'}
          </p>
        </div>

        {/* Editor Form */}
        <Card className="max-w-4xl mx-auto">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              FAQ Details
              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <Switch
                    checked={faq.is_published}
                    onCheckedChange={(checked) => setFaq({ ...faq, is_published: checked })}
                  />
                  <label className="text-sm font-medium">
                    {faq.is_published ? 'Published' : 'Draft'}
                  </label>
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    checked={faq.featured}
                    onCheckedChange={(checked) => setFaq({ ...faq, featured: checked })}
                  />
                  <label className="text-sm font-medium">
                    {faq.featured ? 'Featured' : 'Regular'}
                  </label>
                </div>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <label className="text-sm font-medium mb-2 block">Slug</label>
              <Input
                value={faq.slug}
                onChange={(e) => setFaq({ ...faq, slug: e.target.value })}
                placeholder="unique-slug-for-url"
                className="w-full"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Used in the URL: /faq/{faq.slug || 'your-slug-here'}
              </p>
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">Question</label>
              <Input
                value={faq.question}
                onChange={(e) => setFaq({ ...faq, question: e.target.value })}
                placeholder="Enter the FAQ question"
                className="w-full"
              />
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">Category</label>
              <Select 
                value={faq.category} 
                onValueChange={(value) => setFaq({ ...faq, category: value })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {faqCategories.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">Answer</label>
              <Textarea
                value={faq.answer}
                onChange={(e) => setFaq({ ...faq, answer: e.target.value })}
                placeholder="Enter the detailed answer (Markdown supported)"
                rows={12}
                className="w-full"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Supports Markdown formatting for rich text content
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Tags (comma-separated)</label>
                <Input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  onBlur={() => setFaq({ 
                    ...faq, 
                    tags: tagsInput.split(',').map(tag => tag.trim()).filter(Boolean)
                  })}
                  placeholder="charging, cost, government"
                  className="w-full"
                />
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Affected Models</label>
                <div className="space-y-3">
                  {['Model 3', 'Model Y'].map((model) => (
                    <div key={model} className="flex items-center space-x-2">
                      <Checkbox
                        id={model}
                        checked={faq.affected_models.includes(model)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setFaq({
                              ...faq,
                              affected_models: [...faq.affected_models, model]
                            });
                          } else {
                            setFaq({
                              ...faq,
                              affected_models: faq.affected_models.filter(m => m !== model)
                            });
                          }
                        }}
                      />
                      <label htmlFor={model} className="text-sm font-medium">
                        {model}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-4 pt-6 border-t">
              <Button 
                onClick={handleSave} 
                disabled={saving}
                className="min-w-24"
              >
                {saving ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {saving ? 'Saving...' : (isEditing ? 'Save Changes' : 'Create FAQ')}
              </Button>
              <Button onClick={handleCancel} variant="outline">
                <X className="w-4 h-4 mr-2" />
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default FAQEditor;
