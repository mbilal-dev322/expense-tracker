from django.contrib.auth.models import User
from django.db.models import Sum
from django.utils import timezone
from rest_framework import serializers

from .models import Budget, Category, Expense


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True, min_length=6)

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("Username already taken.")
        return value

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data["username"],
            password=validated_data["password"],
        )


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name"]


class ExpenseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)

    class Meta:
        model = Expense
        fields = [
            "id", "title", "amount", "date", "notes",
            "category", "category_name", "created_at", "updated_at",
        ]

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be greater than zero.")
        return value

    def validate_category(self, value):
        if value is not None and value.owner != self.context["request"].user:
            raise serializers.ValidationError("Invalid category.")
        return value


class BudgetSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True, default="Overall")
    spent = serializers.SerializerMethodField()
    remaining = serializers.SerializerMethodField()
    over_budget = serializers.SerializerMethodField()

    class Meta:
        model = Budget
        fields = [
            "id", "category", "category_name", "monthly_limit",
            "spent", "remaining", "over_budget",
        ]

    def validate_monthly_limit(self, value):
        if value <= 0:
            raise serializers.ValidationError("Budget must be greater than zero.")
        return value

    def validate_category(self, value):
        if value is not None and value.owner != self.context["request"].user:
            raise serializers.ValidationError("Invalid category.")
        return value

    def validate(self, attrs):
        request = self.context["request"]
        category = attrs.get("category", getattr(self.instance, "category", None))
        owner = request.user
        conflict = Budget.objects.filter(owner=owner, category=category)
        if self.instance:
            conflict = conflict.exclude(pk=self.instance.pk)
        if conflict.exists():
            raise serializers.ValidationError("A budget already exists for this category.")
        return attrs

    def _spent(self, obj):
        if "spent" in self.context:
            return self.context["spent"].get(obj.pk, 0)
        today = timezone.localdate()
        qs = Expense.objects.filter(
            owner=obj.owner,
            date__year=today.year,
            date__month=today.month,
        )
        if obj.category_id:
            qs = qs.filter(category_id=obj.category_id)
        return qs.aggregate(total=Sum("amount"))["total"] or 0

    def get_spent(self, obj):
        return self._spent(obj)

    def get_remaining(self, obj):
        return obj.monthly_limit - self._spent(obj)

    def get_over_budget(self, obj):
        return self._spent(obj) > obj.monthly_limit
