import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/ui/AppText";
import {
  treatmentCategories,
  type TreatmentDefinition,
} from "@/features/health/constants/treatments";
import { theme } from "@/constants/theme";

type TreatmentSelectorProps = {
  treatments: TreatmentDefinition[];
  selectedTreatmentId: string | null;
  onSelectTreatmentId: (treatmentId: string | null) => void;
};

const labelsByCategory: Record<string, string> = {
  "thyroid-gland-procedures": "Thyroid Gland Procedures",
  "thyroid-eye-disease-medical-management":
    "Thyroid Eye Disease Medical Management",
  "ted-reconstructive-surgeries": "TED Reconstructive Surgeries",
};

export default function TreatmentSelector({
  treatments,
  selectedTreatmentId,
  onSelectTreatmentId,
}: TreatmentSelectorProps) {
  const [expandedCategories, setExpandedCategories] = useState<
    Record<string, boolean>
  >({
    "thyroid-gland-procedures": true,
    "thyroid-eye-disease-medical-management": true,
    "ted-reconstructive-surgeries": true,
  });

  const grouped = useMemo(() => {
    const canonical = treatmentCategories.map((category) => ({
      category,
      label: labelsByCategory[category],
      items: treatments.filter((treatment) => treatment.category === category),
    }));

    const canonicalSet = new Set(treatmentCategories);
    const nonCanonicalCategories = Array.from(
      new Set(
        treatments
          .map((treatment) => treatment.category ?? "uncategorized")
          .filter((category) => !canonicalSet.has(category as never)),
      ),
    );

    const nonCanonical = nonCanonicalCategories.map((category) => ({
      category,
      label: category,
      items: treatments.filter((treatment) => treatment.category === category),
    }));

    return [...canonical, ...nonCanonical];
  }, [treatments]);

  function toggleCategory(category: string) {
    setExpandedCategories((current) => ({
      ...current,
      [category]: !current[category],
    }));
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Treatment catalog</Text>

      {grouped.map((group) => {
        if (group.items.length === 0) {
          return null;
        }

        const expanded = expandedCategories[group.category];

        return (
          <View key={group.category} style={styles.group}>
            <Pressable
              onPress={() => toggleCategory(group.category)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              accessibilityLabel={`${group.label} section`}
            >
            <View style={styles.groupHeader}>
              <Text style={styles.groupTitle}>{group.label}</Text>
              <Text style={styles.groupHint}>{expanded ? "Hide" : "Show"}</Text>
            </View>
            </Pressable>

            {expanded
              ? group.items.map((treatment) => {
                  const selected = selectedTreatmentId === treatment.id;

                  return (
                    <Pressable
                      key={treatment.id}
                      accessibilityRole="button"
                      accessibilityLabel={treatment.name}
                      accessibilityState={{ selected }}
                      onPress={() => onSelectTreatmentId(treatment.id)}
                      style={[styles.row, selected && styles.selectedRow]}
                    >
                      <Text style={styles.name}>{treatment.name}</Text>
                    </Pressable>
                  );
                })
              : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.sm,
  },
  group: {
    gap: theme.spacing.xs,
  },
  groupHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  groupTitle: {
    ...theme.typography.subheading,
    color: theme.colors.primaryText,
    flex: 1,
  },
  groupHint: {
    ...theme.typography.caption,
    color: theme.colors.secondaryText,
  },
  label: {
    ...theme.typography.caption,
    color: theme.colors.secondaryText,
  },
  row: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  selectedRow: {
    backgroundColor: theme.colors.lightBlue,
  },
  name: {
    ...theme.typography.body,
    color: theme.colors.primaryText,
  },
});
