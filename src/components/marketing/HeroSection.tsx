import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Props = {
  onPrimaryClick?: () => void;
  onSecondaryClick?: () => void;
};

export function HeroSection({ onPrimaryClick, onSecondaryClick }: Props) {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-card/60 px-6 py-10 shadow-sm supports-[backdrop-filter]:bg-card/50 backdrop-blur">
      {/* subtle glow */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute -bottom-28 -right-24 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="rounded-full">
            無料
          </Badge>
          <Badge variant="outline" className="rounded-full">
            参考情報
          </Badge>
          <Badge variant="outline" className="rounded-full">
            APIなし
          </Badge>
        </div>

        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          口コミを読む前に、偏りだけチェック。
        </h1>

        <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          口コミ本文の傾向（短文率・感情語・文体の類似など）をスコア化し、判断の手間を減らします。
          <span className="ml-1">※事実認定や店舗評価は行いません。</span>
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button
            size="lg"
            className="rounded-2xl"
            onClick={onPrimaryClick}
          >
            今すぐチェックする
          </Button>

          <Button
            size="lg"
            variant="secondary"
            className="rounded-2xl"
            onClick={onSecondaryClick}
          >
            プライバシー
          </Button>
        </div>
      </div>
    </section>
  );
}
