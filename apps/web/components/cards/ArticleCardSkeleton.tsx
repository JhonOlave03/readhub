import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

function ArticleCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <Skeleton className="aspect-video w-full rounded-none" />
      <CardHeader className="pt-5">
        <Skeleton className="h-5 w-4/5" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pb-5">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3.5 w-1/2" />
      </CardContent>
    </Card>
  )
}

export { ArticleCardSkeleton }
