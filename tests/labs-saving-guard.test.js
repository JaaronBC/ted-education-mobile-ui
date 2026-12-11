/* global jest, describe, test, expect */

describe("Labs save defensive guard", () => {
  test("forces savingReport true because save path is synchronous and has no natural pending window", () => {
    jest.isolateModules(() => {
      const React = require("react");
      const renderer = require("react-test-renderer");

      const mockAddLabReport = jest.fn();
      const mockGetLabReports = jest.fn(() => [{
        id: 'existing-lab-report',
        pdfFileName: 'existing.pdf',
        collectedAt: '2026-12-10',
        measurements: {
          tsh: null,
          freeT4: null,
          freeT3: null,
          trab: null,
          tsi: null,
          tpo: null,
          selenium: null,
        },
      }]);

      jest.doMock("../src/i18n/LanguageContext", () => ({
        useLanguage: () => ({
          language: "en",
          t: (value) => value,
          tr: (value) => value,
        }),
      }));

      jest.doMock("../src/contexts/AccessibilityContext", () => ({
        useAccessibility: () => ({
          fontScale: 1,
          highContrast: false,
          reduceMotion: false,
        }),
      }));

      jest.doMock("../src/features/health/mockdata/lab-reports", () => ({
        getLabReports: mockGetLabReports,
        addLabReport: mockAddLabReport,
      }));

      jest.doMock(
        "../src/features/health/components/labs/lab-review-modal",
        () => {
          const { Text } = require("react-native");

          function MockLabReviewModal({ onSave }) {
            return React.createElement(
              Text,
              {
                testID: "force-guarded-save",
                onPress: () =>
                  onSave({
                    id: "lab-guard-synthetic",
                    pdfFileName: "guard-report.pdf",
                    collectedAt: "2026-12-10",
                    measurements: {
                      tsh: null,
                      freeT4: null,
                      freeT3: null,
                      trab: null,
                      tsi: null,
                      tpo: null,
                      selenium: null,
                    },
                  }),
              },
              "Force guarded save",
            );
          }

          MockLabReviewModal.displayName = "MockLabReviewModal";

          return {
            __esModule: true,
            default: MockLabReviewModal,
          };
        },
      );

      jest.doMock("react", () => {
        const actual = jest.requireActual("react");
        let stateCall = 0;
        const draftState = {
          pdfFileName: "guarded-state.pdf",
          collectedAt: "2026-12-10",
          measurements: {
            tsh: { value: "1.6", unit: "mIU/L", low: "0.4", high: "4.0" },
            freeT4: { value: "1.2", unit: "ng/dL", low: "0.8", high: "1.8" },
            freeT3: { value: "", unit: "pg/mL", low: "", high: "" },
            trab: { value: "1.5", unit: "IU/L", low: "", high: "1.75" },
            tsi: { value: "", unit: "%", low: "", high: "140" },
            tpo: { value: "90", unit: "IU/mL", low: "", high: "35" },
            selenium: { value: "102", unit: "mcg/L", low: "70", high: "150" },
          },
        };

        const useState = jest.fn((initialValue) => {
          stateCall += 1;

          if (stateCall === 5) {
            return [draftState, jest.fn()];
          }

          if (stateCall === 7) {
            return [true, jest.fn()];
          }

          return actual.useState(initialValue);
        });

        return {
          ...actual,
          useState,
        };
      });

      const Labs = require("../src/app/health/labs").default;

      let tree;
      renderer.act(() => {
        tree = renderer.create(React.createElement(Labs));
      });

      const trigger = tree.root.findByProps({ testID: "force-guarded-save" });
      renderer.act(() => {
        trigger.props.onPress();
      });

      expect(mockAddLabReport).not.toHaveBeenCalled();

      renderer.act(() => {
        tree.unmount();
      });
    });
  });
});
