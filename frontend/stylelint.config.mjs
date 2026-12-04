const stylelintConfig = {
  extends: ["stylelint-config-standard"],
  rules: {
    "media-feature-range-notation": null,
    "no-descending-specificity": null,
    "at-rule-no-unknown": [
      true,
      {
        ignoreAtRules: ["apply", "layer", "tailwind"],
      },
    ],
    "color-no-hex": true,
  },
};

export default stylelintConfig;
