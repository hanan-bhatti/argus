export interface MetricSet {
  threshold: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  roc_auc: number;
  pr_auc?: number;
  recall_at_5pct_fpr?: number;
  recall_at_1pct_fpr?: number;
  brier_score?: number;
  ece?: number;
  confusion_matrix: [[number, number], [number, number]];
  roc_auc_95ci?: [number, number];
  recall_95ci?: [number, number];
}

export interface GeneratorRow {
  id: string;
  label: string;
  family: string;
  numSamples: number;
  cnnOnly: { accuracy: number; recall: number; f1: number; roc_auc: number };
  hybrid: {
    accuracy: number;
    precision: number;
    recall: number;
    f1: number;
    roc_auc: number;
    fn: number;
    fp: number;
  };
}

export const MODEL_VERSION_COMPARISON = [
  {
    feature: "Visual backbone",
    v1: "EfficientNet-B0 (~4M params, 16 MB)",
    v2: "ConvNeXt-Tiny (~28M params, 106 MB)",
  },
  {
    feature: "Training dataset",
    v1: "40,000 images · 6 seen generators",
    v2: "56,290 images · 10 seen + 2 unseen generators",
  },
  {
    feature: "Unseen test suites",
    v1: "BigGAN only (4,000 images)",
    v2: "BigGAN (4,000) + FLUX.1 Schnell (1,112)",
  },
  {
    feature: "Frequency branch",
    v1: "Unwindowed grayscale FFT + Linear LogReg (2.5 KB)",
    v2: "Hann-windowed native RGB+FFT + HistGradientBoosting (1.2 MB)",
  },
  {
    feature: "Depth branch",
    v1: "6 global MiDaS stats + Linear LogReg (1.6 KB)",
    v2: "16 multi-scale/quantile MiDaS stats + HistGradientBoosting (590 KB)",
  },
  {
    feature: "Fusion method",
    v1: "Probability-space Logistic Regression",
    v2: "Logit-space (log-odds) Logistic Regression",
  },
  {
    feature: "Fusion weights (cnn / freq / depth)",
    v1: "Heavy CNN reliance",
    v2: "Balanced: 0.982 / 0.902 / 0.697",
  },
  {
    feature: "Training recipe",
    v1: "Adam (fixed 1e-4), basic JPEG/blur",
    v2: "AdamW, cosine LR, warmup, label smoothing, AMP (fp16), WebP/JPEG/crop/jitter",
  },
  {
    feature: "Decision thresholds",
    v1: "Hardcoded defaults (0.35 / 0.65)",
    v2: "Validation-tuned (0.25 / 0.35, binary 0.455)",
  },
  {
    feature: "Total artifacts size",
    v1: "~16 MB (EfficientNet-B0 only)",
    v2: "~108 MB (ConvNeXt-Tiny) · ~123 MB with legacy v1 backup",
  },
];

export interface ProgressionModel {
  id: string;
  label: string;
  shortLabel: string;
  era: string;
  bigganAccuracy: number;
  bigganRecall: number | null;
  bigganAuc: number | null;
  seenAccuracy: number | null;
  note: string;
  highlight?: boolean;
}

export const LEGACY_PROGRESSION: ProgressionModel[] = [
  {
    id: "human",
    label: "Human eye (GenImage paper)",
    shortLabel: "Human",
    era: "Baseline",
    bigganAccuracy: 0.613,
    bigganRecall: null,
    bigganAuc: null,
    seenAccuracy: null,
    note: "Reported in Zhu et al. (2023): people guess correctly just over 6 out of 10 times on synthetic photos.",
  },
  {
    id: "v1_cnn",
    label: "Simple CNN · EfficientNet-B0",
    shortLabel: "v1 CNN",
    era: "Legacy v1",
    bigganAccuracy: 0.7415,
    bigganRecall: 0.5355,
    bigganAuc: 0.9064,
    seenAccuracy: 0.9449,
    note: "Legacy single-branch CNN. Great on familiar generators, misses nearly half of unseen BigGAN fakes.",
  },
  {
    id: "v1_hybrid",
    label: "Argus v1 Hybrid (prob-space)",
    shortLabel: "v1 Hybrid",
    era: "Legacy v1",
    bigganAccuracy: 0.8005,
    bigganRecall: 0.6495,
    bigganAuc: 0.9603,
    seenAccuracy: 0.9503,
    note: "Original 3-branch fusion using raw probabilities and linear branch heads. Better ranking, still missed 35 of 100 unseen fakes.",
  },
  {
    id: "v2_cnn",
    label: "Bigger CNN · ConvNeXt-Tiny",
    shortLabel: "v2 CNN",
    era: "v2 Ablation",
    bigganAccuracy: 0.6058,
    bigganRecall: 0.242,
    bigganAuc: 0.8853,
    seenAccuracy: 0.9602,
    note: "Even a 7× larger modern CNN collapses to 24.2% recall on unseen BigGAN alone — proving bigger single models aren't enough.",
  },
  {
    id: "v2_hybrid",
    label: "Argus v2 Hybrid (logit-space)",
    shortLabel: "Argus v2",
    era: "Current v2",
    bigganAccuracy: 0.9503,
    bigganRecall: 0.9265,
    bigganAuc: 0.9891,
    seenAccuracy: 0.9762,
    note: "ConvNeXt-Tiny + Hann RGB/FFT (HistGB) + 16-stat MiDaS Depth (HistGB) fused in logit space. Cuts missed fakes by 79% vs v1.",
    highlight: true,
  },
];

export const V2_FUSION = {
  backbone: "convnext_tiny",
  useLogits: true,
  intercept: 0.0439,
  weights: { cnn: 0.9821, freq: 0.9024, depth: 0.6967 },
  thresholds: { t_low: 0.25, t_high: 0.35, t_decision: 0.455 },
  valRocAuc: 0.9963,
  valBrier: 0.0191,
};

export const V1_METRICS = {
  seen_test: {
    numSamples: 6012,
    cnn_only_baseline: {
      threshold: 0.5,
      accuracy: 0.9449,
      precision: 0.9413,
      recall: 0.9491,
      f1: 0.9452,
      roc_auc: 0.9886,
      confusion_matrix: [
        [2828, 178],
        [153, 2853],
      ],
    } as MetricSet,
    argus_hybrid: {
      threshold: 0.5,
      accuracy: 0.9503,
      precision: 0.9486,
      recall: 0.9521,
      f1: 0.9504,
      roc_auc: 0.9861,
      confusion_matrix: [
        [2851, 155],
        [144, 2862],
      ],
    } as MetricSet,
  },
  unseen_BigGAN: {
    numSamples: 4000,
    cnn_only_baseline: {
      threshold: 0.5,
      accuracy: 0.7415,
      precision: 0.9107,
      recall: 0.5355,
      f1: 0.6744,
      roc_auc: 0.9064,
      confusion_matrix: [
        [1895, 105],
        [929, 1071],
      ],
    } as MetricSet,
    argus_hybrid: {
      threshold: 0.5,
      accuracy: 0.8005,
      precision: 0.9305,
      recall: 0.6495,
      f1: 0.765,
      roc_auc: 0.9603,
      confusion_matrix: [
        [1903, 97],
        [701, 1299],
      ],
    } as MetricSet,
  },
};

export const V2_METRICS = {
  seen_test: {
    numSamples: 7690,
    cnn_only_baseline: {
      threshold: 0.5,
      accuracy: 0.9602,
      precision: 0.9702,
      recall: 0.9495,
      f1: 0.9598,
      roc_auc: 0.992,
      pr_auc: 0.9927,
      recall_at_5pct_fpr: 0.9688,
      recall_at_1pct_fpr: 0.8835,
      brier_score: 0.0319,
      ece: 0.0117,
      confusion_matrix: [
        [3733, 112],
        [194, 3651],
      ],
      roc_auc_95ci: [0.99, 0.9939],
      recall_95ci: [0.9429, 0.9561],
    } as MetricSet,
    freq_only: {
      threshold: 0.5,
      accuracy: 0.8628,
      precision: 0.8493,
      recall: 0.8822,
      f1: 0.8654,
      roc_auc: 0.9379,
      pr_auc: 0.9366,
      recall_at_5pct_fpr: 0.6949,
      recall_at_1pct_fpr: 0.3761,
      brier_score: 0.0991,
      ece: 0.0239,
      confusion_matrix: [
        [3243, 602],
        [453, 3392],
      ],
    } as MetricSet,
    depth_only: {
      threshold: 0.5,
      accuracy: 0.7358,
      precision: 0.7704,
      recall: 0.6718,
      f1: 0.7177,
      roc_auc: 0.8184,
      pr_auc: 0.8392,
      recall_at_5pct_fpr: 0.4515,
      recall_at_1pct_fpr: 0.302,
      brier_score: 0.1733,
      ece: 0.0307,
      confusion_matrix: [
        [3075, 770],
        [1262, 2583],
      ],
    } as MetricSet,
    argus_hybrid: {
      threshold: 0.5,
      accuracy: 0.9762,
      precision: 0.9771,
      recall: 0.9753,
      f1: 0.9762,
      roc_auc: 0.997,
      pr_auc: 0.9971,
      recall_at_5pct_fpr: 0.9899,
      recall_at_1pct_fpr: 0.9527,
      brier_score: 0.0184,
      ece: 0.0055,
      confusion_matrix: [
        [3757, 88],
        [95, 3750],
      ],
      roc_auc_95ci: [0.9963, 0.9977],
      recall_95ci: [0.9694, 0.9807],
    } as MetricSet,
    argus_hybrid_tuned: {
      threshold: 0.455,
      accuracy: 0.9761,
      precision: 0.9746,
      recall: 0.9776,
      f1: 0.9761,
      roc_auc: 0.997,
      pr_auc: 0.9971,
      recall_at_5pct_fpr: 0.9899,
      recall_at_1pct_fpr: 0.9527,
      brier_score: 0.0184,
      ece: 0.0055,
      confusion_matrix: [
        [3747, 98],
        [86, 3759],
      ],
      roc_auc_95ci: [0.9963, 0.9977],
      recall_95ci: [0.9725, 0.9824],
    } as MetricSet,
  },
  unseen_BigGAN: {
    numSamples: 4000,
    cnn_only_baseline: {
      threshold: 0.5,
      accuracy: 0.6058,
      precision: 0.8881,
      recall: 0.242,
      f1: 0.3804,
      roc_auc: 0.8853,
      pr_auc: 0.8508,
      recall_at_5pct_fpr: 0.403,
      recall_at_1pct_fpr: 0.0795,
      brier_score: 0.3335,
      ece: 0.3431,
      confusion_matrix: [
        [1939, 61],
        [1516, 484],
      ],
      roc_auc_95ci: [0.8756, 0.8958],
      recall_95ci: [0.2235, 0.2618],
    } as MetricSet,
    freq_only: {
      threshold: 0.5,
      accuracy: 0.8905,
      precision: 0.8301,
      recall: 0.982,
      f1: 0.8997,
      roc_auc: 0.9815,
      pr_auc: 0.9814,
      recall_at_5pct_fpr: 0.8935,
      recall_at_1pct_fpr: 0.742,
      brier_score: 0.0751,
      ece: 0.0969,
      confusion_matrix: [
        [1598, 402],
        [36, 1964],
      ],
    } as MetricSet,
    depth_only: {
      threshold: 0.5,
      accuracy: 0.8948,
      precision: 0.8498,
      recall: 0.959,
      f1: 0.9011,
      roc_auc: 0.9679,
      pr_auc: 0.9675,
      recall_at_5pct_fpr: 0.8875,
      recall_at_1pct_fpr: 0.5545,
      brier_score: 0.0984,
      ece: 0.1621,
      confusion_matrix: [
        [1661, 339],
        [82, 1918],
      ],
    } as MetricSet,
    argus_hybrid: {
      threshold: 0.5,
      accuracy: 0.9457,
      precision: 0.9745,
      recall: 0.9155,
      f1: 0.9441,
      roc_auc: 0.9891,
      pr_auc: 0.984,
      recall_at_5pct_fpr: 0.9875,
      recall_at_1pct_fpr: 0.52,
      brier_score: 0.0443,
      ece: 0.0708,
      confusion_matrix: [
        [1952, 48],
        [169, 1831],
      ],
      roc_auc_95ci: [0.9858, 0.9921],
      recall_95ci: [0.9033, 0.9276],
    } as MetricSet,
    argus_hybrid_tuned: {
      threshold: 0.455,
      accuracy: 0.9503,
      precision: 0.9727,
      recall: 0.9265,
      f1: 0.949,
      roc_auc: 0.9891,
      pr_auc: 0.984,
      recall_at_5pct_fpr: 0.9875,
      recall_at_1pct_fpr: 0.52,
      brier_score: 0.0443,
      ece: 0.0708,
      confusion_matrix: [
        [1948, 52],
        [147, 1853],
      ],
      roc_auc_95ci: [0.9858, 0.9921],
      recall_95ci: [0.9155, 0.9375],
    } as MetricSet,
  },
  unseen_flux: {
    numSamples: 1112,
    cnn_only_baseline: {
      threshold: 0.5,
      accuracy: 0.8588,
      precision: 0.965,
      recall: 0.7446,
      f1: 0.8406,
      roc_auc: 0.9385,
      pr_auc: 0.9526,
      recall_at_5pct_fpr: 0.7842,
      recall_at_1pct_fpr: 0.6583,
      brier_score: 0.1168,
      ece: 0.1077,
      confusion_matrix: [
        [541, 15],
        [142, 414],
      ],
      roc_auc_95ci: [0.9238, 0.9533],
      recall_95ci: [0.7031, 0.7837],
    } as MetricSet,
    freq_only: {
      threshold: 0.5,
      accuracy: 0.8426,
      precision: 0.9262,
      recall: 0.7446,
      f1: 0.8255,
      roc_auc: 0.9456,
      pr_auc: 0.9324,
      recall_at_5pct_fpr: 0.714,
      recall_at_1pct_fpr: 0.3453,
      brier_score: 0.1157,
      ece: 0.1244,
      confusion_matrix: [
        [523, 33],
        [142, 414],
      ],
    } as MetricSet,
    depth_only: {
      threshold: 0.5,
      accuracy: 0.5791,
      precision: 0.6068,
      recall: 0.4496,
      f1: 0.5165,
      roc_auc: 0.6079,
      pr_auc: 0.5958,
      recall_at_5pct_fpr: 0.0755,
      recall_at_1pct_fpr: 0.0324,
      brier_score: 0.2514,
      ece: 0.0844,
      confusion_matrix: [
        [394, 162],
        [306, 250],
      ],
    } as MetricSet,
    argus_hybrid: {
      threshold: 0.5,
      accuracy: 0.8678,
      precision: 0.9723,
      recall: 0.7572,
      f1: 0.8514,
      roc_auc: 0.9738,
      pr_auc: 0.9743,
      recall_at_5pct_fpr: 0.8669,
      recall_at_1pct_fpr: 0.6835,
      brier_score: 0.1082,
      ece: 0.1146,
      confusion_matrix: [
        [544, 12],
        [135, 421],
      ],
      roc_auc_95ci: [0.9663, 0.9807],
      recall_95ci: [0.7253, 0.7915],
    } as MetricSet,
    argus_hybrid_tuned: {
      threshold: 0.455,
      accuracy: 0.8696,
      precision: 0.9703,
      recall: 0.7626,
      f1: 0.854,
      roc_auc: 0.9738,
      pr_auc: 0.9743,
      recall_at_5pct_fpr: 0.8669,
      recall_at_1pct_fpr: 0.6835,
      brier_score: 0.1082,
      ece: 0.1146,
      confusion_matrix: [
        [543, 13],
        [132, 424],
      ],
      roc_auc_95ci: [0.9663, 0.9807],
      recall_95ci: [0.7297, 0.7975],
    } as MetricSet,
  },
};

export const V2_PER_GENERATOR: GeneratorRow[] = [
  {
    id: "kandinsky",
    label: "Kandinsky 2.2",
    family: "Diffusion",
    numSamples: 600,
    cnnOnly: { accuracy: 0.9817, recall: 0.99, f1: 0.9818, roc_auc: 0.9969 },
    hybrid: { accuracy: 0.995, precision: 0.9934, recall: 0.9967, f1: 0.995, roc_auc: 0.9999, fn: 1, fp: 2 },
  },
  {
    id: "sdxl",
    label: "SDXL",
    family: "Latent Diffusion",
    numSamples: 750,
    cnnOnly: { accuracy: 0.988, recall: 0.992, f1: 0.988, roc_auc: 0.9997 },
    hybrid: { accuracy: 0.9933, precision: 0.9894, recall: 0.9973, f1: 0.9934, roc_auc: 0.9997, fn: 1, fp: 4 },
  },
  {
    id: "pixart",
    label: "PixArt-Σ",
    family: "DiT",
    numSamples: 600,
    cnnOnly: { accuracy: 0.985, recall: 0.9933, f1: 0.9851, roc_auc: 0.9982 },
    hybrid: { accuracy: 0.9883, precision: 0.9867, recall: 0.99, f1: 0.9884, roc_auc: 0.9986, fn: 3, fp: 4 },
  },
  {
    id: "glide",
    label: "GLIDE",
    family: "Diffusion",
    numSamples: 820,
    cnnOnly: { accuracy: 0.9549, recall: 0.9415, f1: 0.9543, roc_auc: 0.993 },
    hybrid: { accuracy: 0.9854, precision: 0.9784, recall: 0.9927, f1: 0.9855, roc_auc: 0.9988, fn: 3, fp: 9 },
  },
  {
    id: "ADM",
    label: "ADM",
    family: "Diffusion",
    numSamples: 820,
    cnnOnly: { accuracy: 0.961, recall: 0.961, f1: 0.961, roc_auc: 0.9931 },
    hybrid: { accuracy: 0.9817, precision: 0.9691, recall: 0.9951, f1: 0.9819, roc_auc: 0.9985, fn: 2, fp: 13 },
  },
  {
    id: "stable_diffusion_v_1_5",
    label: "Stable Diffusion 1.5",
    family: "Latent Diffusion",
    numSamples: 820,
    cnnOnly: { accuracy: 0.9695, recall: 0.9732, f1: 0.9696, roc_auc: 0.9941 },
    hybrid: { accuracy: 0.9768, precision: 0.978, recall: 0.9756, f1: 0.9768, roc_auc: 0.9964, fn: 10, fp: 9 },
  },
  {
    id: "stable_diffusion_v_1_4",
    label: "Stable Diffusion 1.4",
    family: "Latent Diffusion",
    numSamples: 820,
    cnnOnly: { accuracy: 0.9659, recall: 0.9683, f1: 0.9659, roc_auc: 0.9936 },
    hybrid: { accuracy: 0.9744, precision: 0.9687, recall: 0.9805, f1: 0.9745, roc_auc: 0.9981, fn: 8, fp: 13 },
  },
  {
    id: "VQDM",
    label: "VQDM",
    family: "VQ Diffusion",
    numSamples: 820,
    cnnOnly: { accuracy: 0.9378, recall: 0.9073, f1: 0.9358, roc_auc: 0.9858 },
    hybrid: { accuracy: 0.9671, precision: 0.9705, recall: 0.9634, f1: 0.967, roc_auc: 0.997, fn: 15, fp: 12 },
  },
  {
    id: "Midjourney",
    label: "Midjourney",
    family: "Proprietary",
    numSamples: 820,
    cnnOnly: { accuracy: 0.928, recall: 0.8756, f1: 0.9241, roc_auc: 0.9844 },
    hybrid: { accuracy: 0.9598, precision: 0.9772, recall: 0.9415, f1: 0.959, roc_auc: 0.9933, fn: 24, fp: 9 },
  },
  {
    id: "wukong",
    label: "Wukong",
    family: "Latent Diffusion",
    numSamples: 820,
    cnnOnly: { accuracy: 0.9451, recall: 0.9195, f1: 0.9437, roc_auc: 0.9834 },
    hybrid: { accuracy: 0.95, precision: 0.9671, recall: 0.9317, f1: 0.9491, roc_auc: 0.9897, fn: 28, fp: 13 },
  },
];
