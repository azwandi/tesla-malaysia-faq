import { SearchHero } from "@/components/SearchHero";
import { FAQList } from "@/components/FAQ";
import { CategoriesSection } from "@/components/CategoriesSection";
import { fetchFeaturedFAQs } from "@/data/faqs";

const Index = () => {
  return (
    <div className="min-h-screen">
      <SearchHero />
      <CategoriesSection />
      <FAQList fetchFunction={fetchFeaturedFAQs} />
    </div>
  );
};

export default Index;
