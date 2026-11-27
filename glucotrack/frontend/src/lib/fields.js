// The eight screening factors. Ranges match backend/app/ml/predictor.py (the server validates again).
export const FIELDS = [
  { key: "pregnancies", label: "Pregnancies", unit: "count", min: 0, max: 20, step: 1, integer: true,
    hint: "Number of times pregnant. Enter 0 if not applicable.", placeholder: "for example 2" },
  { key: "glucose", label: "Glucose", unit: "mg/dL", min: 40, max: 400, step: 1,
    hint: "Plasma glucose 2 hours after an oral glucose tolerance test.", placeholder: "for example 120" },
  { key: "blood_pressure", label: "Blood pressure", short: "Blood pressure", unit: "mmHg", min: 30, max: 160, step: 1,
    hint: "Diastolic blood pressure (the lower number).", placeholder: "for example 72" },
  { key: "skin_thickness", label: "Skin thickness", short: "Skin thickness", unit: "mm", min: 5, max: 100, step: 1,
    hint: "Triceps skin-fold thickness.", placeholder: "for example 29" },
  { key: "insulin", label: "Insulin", unit: "µU/mL", min: 5, max: 900, step: 1,
    hint: "2-hour serum insulin.", placeholder: "for example 125" },
  { key: "bmi", label: "BMI", unit: "kg/m²", min: 12, max: 70, step: 0.1,
    hint: "Body mass index: weight (kg) ÷ height (m)².", placeholder: "for example 32.0" },
  { key: "pedigree", label: "Diabetes pedigree function", short: "Family history score", unit: "score", min: 0.05, max: 2.5, step: 0.001,
    hint: "Family-history score (about 0.08 to 2.4; average 0.47).", placeholder: "for example 0.47" },
  { key: "age", label: "Age", unit: "years", min: 18, max: 110, step: 1, integer: true,
    hint: "Age in whole years. The model was trained on adults 21 and over.", placeholder: "for example 35" },
];

export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.key, f]));

export const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.key, ""]));

// Example profiles, clearly labelled as examples in the UI.
export const EXAMPLES = {
  typical: { label: "Typical values", values: { pregnancies: 2, glucose: 117, blood_pressure: 72, skin_thickness: 29, insulin: 125, bmi: 32, pedigree: 0.37, age: 29 } },
  elevated: { label: "Elevated glucose", values: { pregnancies: 4, glucose: 172, blood_pressure: 78, skin_thickness: 34, insulin: 210, bmi: 36.4, pedigree: 0.72, age: 47 } },
  low: { label: "Low-risk profile", values: { pregnancies: 1, glucose: 89, blood_pressure: 66, skin_thickness: 23, insulin: 94, bmi: 24.3, pedigree: 0.24, age: 24 } },
};

export function validateFactors(values) {
  const errors = {};
  for (const f of FIELDS) {
    const raw = values[f.key];
    if (raw === "" || raw == null) { errors[f.key] = "Required"; continue; }
    const v = Number(raw);
    if (!Number.isFinite(v)) errors[f.key] = "Enter a number";
    else if (v < f.min || v > f.max) errors[f.key] = `Must be between ${f.min} and ${f.max} ${f.unit}`;
    else if (f.integer && !Number.isInteger(v)) errors[f.key] = "Whole number only";
  }
  return errors;
}

export const toNumbers = (values) => Object.fromEntries(FIELDS.map((f) => [f.key, Number(values[f.key])]));
