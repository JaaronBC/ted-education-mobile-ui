import { useLanguage as useLocale10 } from '@/i18n/LanguageContext';
import { View, StyleSheet, ScrollView, Pressable } from "react-native";
import { Slot, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import AppCard from "@/components/ui/app-card";
import { theme } from "@/constants/theme";
import SectionHeader from "@/components/ui/section-header";
import { healthCategories } from "@/features/health/constants/health-categories";

import { AppText as Text } from "@/components/ui/AppText";
import { HealthWorkspace } from "@/features/health/storage/HealthWorkspace";

export default function HealthLayout() {
  const { t: tr10 } = useLocale10();

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.navContainer}>
          <SectionHeader title={tr10("My Health")} BackButton onBackPress={()=>router.replace("/(tabs)/health")} />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsContainer}
          >
            {healthCategories.map((category) => (
              <Pressable accessibilityRole="button"
                key={category.id}
                onPress={() => router.replace(category.route)}
                style={styles.card}
              >
                <AppCard style={styles.tab}>
                  <Text style={styles.tabTitle}>{tr10(category.title)}</Text>
                </AppCard>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <Text
          style={{
            paddingHorizontal: 20,
            paddingVertical: 12,
            color: theme.colors.secondaryText,
            fontSize: 13,
          }}
        >{tr10("Development preview. Records are saved on this device for your account only. Do not enter real patient information.")} </Text>

        <View
          style={styles.content}
        >
          <HealthWorkspace><Slot /></HealthWorkspace>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  navContainer: {
    paddingHorizontal: theme.layout.screenPadding,
    paddingTop: theme.spacing.xs,
  },
  tabsContainer: {
    paddingVertical: theme.spacing.xs,
  },
  tab: {
    marginRight: theme.spacing.xs,
  },
  tabTitle: {
    ...theme.typography.subtitle,
    marginBottom: theme.spacing.xs,
  },
  card: {
    marginBottom: theme.spacing.sm,
  },
});
