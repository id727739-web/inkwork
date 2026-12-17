/*
 * Universal Board Assist (Inkwork Edition) — site configuration.
 * Defaults to id727739-web/inkwork and auto-detects owner/repo when hosted on *.github.io.
 */
window.BOARD_ASSIST_CONFIG = {
  GITHUB_OWNER: "id727739-web",
  GITHUB_REPO: "inkwork",
  GITHUB_BRANCH: "main",
  DATA_PREFIX: "assist/data/",
  WORKFLOW_DEPLOY: "pages.yml",
  WORKFLOW_TRAIN: "train-assist.yml",
  WORKFLOW_PLAY: "play-assist.yml",
  // Optional: override Pages URL. Auto-detected on *.github.io when blank.
  SITE_URL: "https://id727739-web.github.io/inkwork/assist/",
  // Optional: override raw data base.
  RAW_DATA_BASE: ""
};
