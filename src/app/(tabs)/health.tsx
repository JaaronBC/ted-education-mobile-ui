import { useLanguage as useLocale10 } from '@/i18n/LanguageContext';
import { StyleSheet, ScrollView } from "react-native";
import { AppText as Text } from "@/components/ui/AppText";
import ScreenContainer from "@/components/ui/screen-container";
import SectionHeader from "@/components/ui/section-header";
import HealthCategoryCard from "@/features/health/components/health-category-card";
import { healthCategories } from "@/features/health/constants/health-categories";
import { theme } from "@/constants/theme";

export default function HealthScreen() {
  const { t: tr10 } = useLocale10();

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={styles.container}>
        <SectionHeader title={tr10("My Health")} />

        <Text style={{
          color: theme.colors.secondaryText,
          fontSize: 13,
          lineHeight: 20,
        }}>{tr10("Development preview. Sign in to save records on this device. No cloud sync. Do not enter real patient information.")} </Text>

        {healthCategories.map((category) => {
          return (
            <HealthCategoryCard
              key={category.id}
              title={tr10(category.title)}
              description={tr10(category.description)}
              icon={category.icon}
              route={category.route}
            />
          );
        })}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
});
