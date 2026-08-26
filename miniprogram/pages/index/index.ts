import type { Ingredient } from '../../models/ingredient';
import type { PantryItem } from '../../models/pantry';
import type { RecipeRecommendation } from '../../models/recommendation';
import { mockRecipes } from '../../mock/recipes';
import { getIngredientsByIds } from '../../services/ingredient.service';
import { readPantryItems } from '../../services/pantry.service';
import { addShoppingListStoreItems } from '../../stores/shopping-list.store';
import { readBrowsingHistoryRecipeIds, readUserProfile } from '../../stores/user.store';
import { getExpiryInfo, sortByExpiryPriority } from '../../utils/expiry';
import { getRecipeThumbnail } from '../../utils/recipe-image';
import { recommendRecipes } from '../../utils/recommend';
const FALLBACK_IMAGE = '/assets/images/recipe-placeholder.png';
const HOME_RECIPE_LIMIT = 3;
type PantryStatus = 'loading' | 'ready' | 'error';
interface MissingIngredientView {
    id: string;
    name: string;
    amountText: string;
}
interface RecipeView {
    id: string;
    name: string;
    timeText: string;
    coverImage: string;
    imageFallbackUsed: boolean;
    imageHidden: boolean;
    ownedIngredientCount: number;
    requiredIngredientCount: number;
    missingIngredients: MissingIngredientView[];
}
interface PriorityPantryView {
    id: string;
    name: string;
    expiryLabel: string;
    image: string;
}
interface HomePageData {
    statusBarHeight: number;
    navBarHeight: number;
    capsuleReserveWidth: number;
    loading: boolean;
    pantryStatus: PantryStatus;
    errorMessage: string;
    pantryItemCount: number;
    availableRecipeCount: number;
    expiringPantryCount: number;
    expiringIngredientIds: string[];
    priorityPantryItems: PriorityPantryView[];
    recipes: RecipeView[];
    hasPrimaryRecipe: boolean;
    primaryRecipeReady: boolean;
    primaryRecommendationReason: string;
    addingMissingIngredients: boolean;
}
interface IndexPageInstance {
    data: HomePageData;
    setData(data: Partial<HomePageData>): void;
    loadHomeData(): Promise<void>;
}
function getHomeLayout(): Pick<HomePageData, 'statusBarHeight' | 'navBarHeight' | 'capsuleReserveWidth'> {
    const windowInfo = (wx as unknown as {
        getWindowInfo(): { statusBarHeight?: number; windowWidth?: number };
    }).getWindowInfo();
    const statusBarHeight = windowInfo.statusBarHeight || 0;
    const getMenuButtonRect = (wx as unknown as {
        getMenuButtonBoundingClientRect?: () => {
            top: number;
            left: number;
            height: number;
        };
    }).getMenuButtonBoundingClientRect;
    if (typeof getMenuButtonRect !== 'function')
        return { statusBarHeight, navBarHeight: 44, capsuleReserveWidth: 112 };
    const menuButtonRect = getMenuButtonRect();
    const windowWidth = windowInfo.windowWidth || 375;
    const verticalGap = Math.max(menuButtonRect.top - statusBarHeight, 4);
    return { statusBarHeight, navBarHeight: menuButtonRect.height + verticalGap * 2, capsuleReserveWidth: Math.max(windowWidth - menuButtonRect.left + 12, 104) };
}
function getDatasetId(event: {
    currentTarget?: {
        dataset?: {
            id?: string;
        };
    };
}): string {
    return event.currentTarget?.dataset?.id || '';
}
function toRecipeView(item: RecipeRecommendation, ingredientsById: Map<string, Ingredient>): RecipeView {
    const recipe = item.recipe;
    return {
        id: recipe.id,
        name: recipe.name,
        timeText: `${recipe.timeMinutes} 分钟`,
        coverImage: getRecipeThumbnail(recipe.id),
        imageFallbackUsed: false,
        imageHidden: false,
        ownedIngredientCount: Math.max(0, recipe.requiredIngredientIds.length - item.missingRequiredIngredientIds.length),
        requiredIngredientCount: recipe.requiredIngredientIds.length,
        missingIngredients: item.missingRequiredIngredientIds.map((id) => {
            const ingredient = recipe.ingredients.find((entry) => entry.ingredientId === id);
            return { id, name: ingredient?.name || ingredientsById.get(id)?.name || id, amountText: ingredient?.amount || '' };
        })
    };
}
function getRecommendationReason(item: RecipeRecommendation, recipe: RecipeView): string {
    const expiryReason = item.signals?.find((signal) => signal.type === 'expiring-pantry')?.reason;
    if (expiryReason)
        return expiryReason;
    if (recipe.requiredIngredientCount > 0 && recipe.ownedIngredientCount === recipe.requiredIngredientCount)
        return '所需主要食材已备齐，适合今晚直接开始做。';
    if (item.matchRate > 0)
        return `现有食材匹配度 ${item.matchRate}%，准备起来更省心。`;
    if (item.recipe.timeMinutes <= 15)
        return '制作时间较短，适合快速安排一餐。';
    return item.reason || '根据当前冰箱食材推荐。';
}
function getActivePantryItems(items: PantryItem[]): PantryItem[] {
    return items.filter((item) => item.status === 'active' && item.quantity > 0);
}
Page({
    data: {
        statusBarHeight: 0, navBarHeight: 44, capsuleReserveWidth: 112, loading: true, pantryStatus: 'loading', errorMessage: '', pantryItemCount: 0, availableRecipeCount: 0, expiringPantryCount: 0, expiringIngredientIds: [], priorityPantryItems: [], recipes: [], hasPrimaryRecipe: false, primaryRecipeReady: false, primaryRecommendationReason: '', addingMissingIngredients: false
    } as HomePageData,
    onLoad(this: IndexPageInstance) {
        this.setData(getHomeLayout());
        this.loadHomeData();
    },
    onShow(this: IndexPageInstance) {
        if (!this.data.loading)
            return this.loadHomeData();
    },
    async loadHomeData(this: IndexPageInstance) {
        this.setData({ loading: true, pantryStatus: 'loading', errorMessage: '' });
        try {
            const pantryResult = await readPantryItems();
            if (!pantryResult.ok) {
                this.setData({ loading: false, pantryStatus: 'error', errorMessage: pantryResult.message || '冰箱数据读取失败，请重试。', pantryItemCount: 0, availableRecipeCount: 0, expiringPantryCount: 0, expiringIngredientIds: [], priorityPantryItems: [], recipes: [], hasPrimaryRecipe: false, primaryRecipeReady: false, primaryRecommendationReason: '', addingMissingIngredients: false });
                return;
            }
            const [profile, history] = await Promise.all([readUserProfile(), readBrowsingHistoryRecipeIds()]);
            const activePantryItems = getActivePantryItems(pantryResult.data);
            if (activePantryItems.length === 0) {
                this.setData({ loading: false, pantryStatus: 'ready', errorMessage: '', pantryItemCount: 0, availableRecipeCount: 0, expiringPantryCount: 0, expiringIngredientIds: [], priorityPantryItems: [], recipes: [], hasPrimaryRecipe: false, primaryRecipeReady: false, primaryRecommendationReason: '', addingMissingIngredients: false });
                return;
            }
            const pantryIngredientIds = Array.from(new Set(activePantryItems.map((item) => item.ingredientId)));
            const expiringItems = sortByExpiryPriority(activePantryItems).filter((item) => ['today', 'tomorrow', 'three-days'].includes(getExpiryInfo(item.expireDate).level));
            const ingredientsById = new Map((await getIngredientsByIds(pantryIngredientIds)).map((ingredient) => [ingredient.id, ingredient]));
            const recommendations = recommendRecipes(mockRecipes, {
                ingredientIds: pantryIngredientIds, pantryItems: activePantryItems, tasteTags: profile.tasteTags, dislikedIngredientIds: profile.dislikedIngredientIds, dislikedIngredients: profile.dislikedIngredients, allergenTags: profile.allergenTags, dietTypes: profile.dietTypes, maxTimeMinutes: profile.maxTimeMinutes, maxDifficulty: profile.maxDifficulty, availableTools: profile.availableTools, commonIngredientIds: profile.commonIngredientIds, recentRecipeIds: history
            });
            const availableRecipeCount = recommendations.filter((item) => item.missingRequiredIngredientIds.length === 0).length;
            const primaryRecommendation = recommendations.find((item) => item.missingRequiredIngredientIds.length === 0) || recommendations[0];
            const visibleRecommendations = primaryRecommendation
                ? [primaryRecommendation, ...recommendations.filter((item) => item !== primaryRecommendation).slice(0, HOME_RECIPE_LIMIT - 1)]
                : [];
            const recipes = visibleRecommendations.map((item) => toRecipeView(item, ingredientsById));
            const primaryRecipeReady = Boolean(primaryRecommendation && primaryRecommendation.missingRequiredIngredientIds.length === 0);
            this.setData({
                loading: false, pantryStatus: 'ready', errorMessage: '', pantryItemCount: activePantryItems.length, availableRecipeCount, expiringPantryCount: expiringItems.length, expiringIngredientIds: Array.from(new Set(expiringItems.map((item) => item.ingredientId))), priorityPantryItems: expiringItems.slice(0, 2).map((item) => ({ id: item.id, name: item.name, expiryLabel: getExpiryInfo(item.expireDate).label, image: '' })), recipes, hasPrimaryRecipe: recipes.length > 0, primaryRecipeReady, primaryRecommendationReason: recipes[0] && visibleRecommendations[0] ? getRecommendationReason(visibleRecommendations[0], recipes[0]) : '', addingMissingIngredients: false
            });
        }
        catch (_error) {
            this.setData({ loading: false, pantryStatus: 'error', errorMessage: '冰箱数据读取失败，请重试。', pantryItemCount: 0, availableRecipeCount: 0, expiringPantryCount: 0, expiringIngredientIds: [], priorityPantryItems: [], recipes: [], hasPrimaryRecipe: false, primaryRecipeReady: false, primaryRecommendationReason: '', addingMissingIngredients: false });
        }
    },
    onRetry(this: IndexPageInstance) { return this.loadHomeData(); },
    goToIngredients() { wx.navigateTo({ url: '/packages/food/pages/ingredients/index' }); },
    goToPantry() { wx.navigateTo({ url: '/packages/food/pages/pantry/index' }); },
    goToFridgeScan() { wx.navigateTo({ url: '/packages/food/pages/fridge-scan/index' }); },
    goToExpiringRecommendations(this: IndexPageInstance) {
        if (this.data.expiringIngredientIds.length > 0)
            wx.navigateTo({ url: `/packages/recipes/pages/recipe-list/index?source=expiring&ingredientIds=${encodeURIComponent(this.data.expiringIngredientIds.join(','))}` });
    },
    goToHotRecipe(this: IndexPageInstance) {
        if (!this.data.primaryRecipeReady)
            return;
        const recipe = this.data.recipes[0];
        if (recipe)
            wx.navigateTo({ url: `/packages/recipes/pages/recipe-detail/index?recipeId=${recipe.id}` });
    },
    async addPrimaryMissingIngredients(this: IndexPageInstance) {
        if (this.data.primaryRecipeReady)
            return;
        const recipe = this.data.recipes[0];
        if (!recipe || recipe.missingIngredients.length === 0 || this.data.addingMissingIngredients)
            return;
        this.setData({ addingMissingIngredients: true });
        try {
            const result = await addShoppingListStoreItems(recipe.missingIngredients.map((item) => ({ ingredientId: item.id, name: item.name, amountText: item.amountText || '适量', sourceRecipeId: recipe.id, sourceRecipeName: recipe.name })));
            const title = result.ok ? result.data.addedCount > 0 ? '已加入购物清单' : '食材已在购物清单中' : result.message || '加入购物清单失败，请重试';
            wx.showToast({ title, icon: result.ok && result.data.addedCount > 0 ? 'success' : 'none' });
        }
        catch (_error) {
            wx.showToast({ title: '加入购物清单失败，请重试', icon: 'none' });
        }
        finally {
            this.setData({ addingMissingIngredients: false });
        }
    },
    onImageError(this: IndexPageInstance, event: {
        currentTarget?: {
            dataset?: {
                id?: string;
            };
        };
    }) {
        const id = getDatasetId(event);
        if (!id)
            return;
        this.setData({ recipes: this.data.recipes.map((item) => {
                if (item.id !== id || item.imageHidden)
                    return item;
                if (item.imageFallbackUsed)
                    return { ...item, imageHidden: true };
                return { ...item, coverImage: FALLBACK_IMAGE, imageFallbackUsed: true };
            }) });
    },
    onPriorityImageError(this: IndexPageInstance, event: {
        currentTarget?: {
            dataset?: {
                id?: string;
            };
        };
    }) {
        const id = getDatasetId(event);
        if (id)
            this.setData({ priorityPantryItems: this.data.priorityPantryItems.map((item) => item.id === id ? { ...item, image: '' } : item) });
    },
    onRecipeTap(event: {
        currentTarget?: {
            dataset?: {
                id?: string;
            };
        };
    }) {
        const id = getDatasetId(event);
        if (id)
            wx.navigateTo({ url: `/packages/recipes/pages/recipe-detail/index?recipeId=${id}` });
    }
});
