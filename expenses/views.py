import csv
import datetime
import io

from django.contrib.auth import authenticate
from django.db.models import Q, Sum
from django.db.models.functions import TruncMonth
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import Budget, Category, Expense
from .serializers import (
    BudgetSerializer,
    CategorySerializer,
    ExpenseSerializer,
    RegisterSerializer,
)


class OwnedViewSet(viewsets.ModelViewSet):
    """A viewset where every user only ever sees and touches their own rows."""

    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(owner=self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class ExpenseViewSet(OwnedViewSet):
    serializer_class = ExpenseSerializer
    queryset = Expense.objects.all()

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        category = params.get("category")
        if category:
            qs = qs.filter(category_id=category)
        search = params.get("search")
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(notes__icontains=search))
        start = params.get("start")
        if start:
            qs = qs.filter(date__gte=start)
        end = params.get("end")
        if end:
            qs = qs.filter(date__lte=end)
        return qs


class CategoryViewSet(OwnedViewSet):
    serializer_class = CategorySerializer
    queryset = Category.objects.all()


class BudgetViewSet(OwnedViewSet):
    serializer_class = BudgetSerializer
    queryset = Budget.objects.select_related("category")

    def get_queryset(self):
        return super().get_queryset().select_related("category")


@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "username": user.username}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    user = authenticate(
        username=request.data.get("username"),
        password=request.data.get("password"),
    )
    if user is None:
        return Response({"error": "Invalid credentials."}, status=status.HTTP_400_BAD_REQUEST)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "username": user.username})


def previous_month(year, month):
    if month == 1:
        return year - 1, 12
    return year, month - 1


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def summary(request):
    all_expenses = Expense.objects.filter(owner=request.user).select_related("category")
    expenses = all_expenses
    start = request.query_params.get("start")
    if start:
        expenses = expenses.filter(date__gte=start)
    end = request.query_params.get("end")
    if end:
        expenses = expenses.filter(date__lte=end)

    total = sum((e.amount for e in expenses), 0)
    by_category = {}
    for e in expenses:
        name = e.category.name if e.category else "Uncategorized"
        by_category[name] = by_category.get(name, 0) + e.amount

    today = timezone.localdate()
    this_year, this_month = today.year, today.month
    last_year, last_month = previous_month(this_year, this_month)

    this_month_total = all_expenses.filter(
        date__year=this_year, date__month=this_month
    ).aggregate(total=Sum("amount"))["total"] or 0
    last_month_total = all_expenses.filter(
        date__year=last_year, date__month=last_month
    ).aggregate(total=Sum("amount"))["total"] or 0

    months = []
    y, m = this_year, this_month
    for _ in range(6):
        months.append((y, m))
        y, m = previous_month(y, m)
    months.reverse()
    first_year, first_month = months[0]
    first_day = datetime.date(first_year, first_month, 1)
    month_totals = {
        (row["month"].year, row["month"].month): row["total"]
        for row in all_expenses.filter(date__gte=first_day)
        .annotate(month=TruncMonth("date"))
        .values("month")
        .annotate(total=Sum("amount"))
    }
    trend = [
        {
            "month": f"{y:04d}-{m:02d}",
            "label": datetime.date(y, m, 1).strftime("%b"),
            "total": month_totals.get((y, m), 0),
        }
        for y, m in months
    ]

    budgets = list(Budget.objects.filter(owner=request.user).select_related("category"))
    month_expenses = all_expenses.filter(date__year=this_year, date__month=this_month)
    by_cat = {
        row["category_id"]: row["total"]
        for row in month_expenses.exclude(category=None)
        .values("category_id")
        .annotate(total=Sum("amount"))
    }
    spent_by_budget = {
        b.pk: (by_cat.get(b.category_id, 0) if b.category_id else this_month_total)
        for b in budgets
    }
    budget_data = BudgetSerializer(
        budgets, many=True, context={"request": request, "spent": spent_by_budget}
    ).data

    return Response(
        {
            "total": total,
            "count": expenses.count(),
            "by_category": [
                {"name": name, "total": amount}
                for name, amount in sorted(by_category.items(), key=lambda kv: -kv[1])
            ],
            "this_month": this_month_total,
            "last_month": last_month_total,
            "trend": trend,
            "budgets": budget_data,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def export_expenses(request):
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Date", "Title", "Category", "Amount", "Notes"])
    rows = (
        Expense.objects.filter(owner=request.user)
        .select_related("category")
        .order_by("date", "id")
    )
    for e in rows:
        writer.writerow(
            [
                e.date.isoformat(),
                e.title,
                e.category.name if e.category else "Uncategorized",
                f"{e.amount:.2f}",
                e.notes,
            ]
        )
    response = HttpResponse(buffer.getvalue(), content_type="text/csv")
    response["Content-Disposition"] = 'attachment; filename="expenses.csv"'
    return response
