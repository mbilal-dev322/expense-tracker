from django.contrib import admin

from .models import Budget, Category, Expense

admin.site.register([Budget, Category, Expense])
