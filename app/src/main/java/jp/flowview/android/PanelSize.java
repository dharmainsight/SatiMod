package jp.flowview.android;

enum PanelSize {
    SMALL(1, 3), HALF(1, 2), LARGE(2, 3);

    private final int parts, total;

    PanelSize(int parts, int total) {
        this.parts = parts;
        this.total = total;
    }

    int height(int available) {
        return Math.round(available * (float) parts / total);
    }

    // The page above the panel has a fixed layout weight of one.
    float weight() {
        return (float) parts / (total - parts);
    }
}
